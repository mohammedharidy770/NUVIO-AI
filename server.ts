import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  hashPassword,
  readUsers,
  readUserWorkspace,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  writeUsers,
  writeUserWorkspace,
} from './server/authStore.ts';
import { runAiNuvioTurn } from './server/aiTools.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(express.json({ limit: '4mb' }));

function extractBearerUser(req: express.Request) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice('Bearer '.length).trim();
  return verifySessionToken(token);
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'nuvio-server' });
});

// Auth endpoints
app.post('/api/auth/register', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const name = String(req.body?.name || '').trim() || email.split('@')[0];

    if (!email || !email.includes('@') || email.length > 120) {
      res.status(400).json({ error: 'البريد الإلكتروني غير صالح' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
      return;
    }

    const users = await readUsers();
    if (users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'هذا البريد الإلكتروني مسجل بالفعل' });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const user = {
      id: `usr_${crypto.randomUUID().slice(0, 12)}`,
      email,
      name,
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    users.push(user);
    await writeUsers(users);

    const token = signSessionToken({ id: user.id, email: user.email, name: user.name });
    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'تعذر إنشاء الحساب حالياً' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور' });
      return;
    }

    const users = await readUsers();
    const found = users.find((u) => u.email === email);
    if (!found || !verifyPassword(password, found.passwordHash, found.salt)) {
      res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
      return;
    }

    const token = signSessionToken({ id: found.id, email: found.email, name: found.name });
    res.json({
      token,
      user: { id: found.id, email: found.email, name: found.name },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'تعذر تسجيل الدخول حالياً' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const user = extractBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'غير مصرح' });
    return;
  }
  res.json({ user });
});

// Cloud Sync endpoints (user-isolated)
app.get('/api/sync/state', async (req, res) => {
  const user = extractBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'يجب تسجيل الدخول للمزامنة' });
    return;
  }
  try {
    const state = await readUserWorkspace(user.id);
    res.json({ state });
  } catch (err) {
    console.error('Sync pull error:', err);
    res.status(500).json({ error: 'فشل تحميل البيانات السحابية' });
  }
});

app.put('/api/sync/state', async (req, res) => {
  const user = extractBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'يجب تسجيل الدخول للمزامنة' });
    return;
  }
  const incoming = req.body?.state;
  if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.tasks)) {
    res.status(400).json({ error: 'تنسيق البيانات غير صالح' });
    return;
  }
  try {
    await writeUserWorkspace(user.id, incoming);
    res.json({ ok: true, syncedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Sync push error:', err);
    res.status(500).json({ error: 'فشل حفظ البيانات السحابية' });
  }
});

// AI Nuvio endpoint
app.post('/api/ai/chat', async (req, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    if (!message || message.length > 4000) {
      res.status(400).json({ error: 'الرسالة مطلوبة ويجب ألا تتجاوز 4000 حرف' });
      return;
    }

    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const skill = req.body?.skill || 'planning';
    const memoryEnabled = Boolean(req.body?.memoryEnabled);
    const memorySummary = String(req.body?.memorySummary || '');
    const state = req.body?.state;

    if (!state || typeof state !== 'object' || !Array.isArray(state.tasks)) {
      res.status(400).json({ error: 'سياق التطبيق غير مكتمل' });
      return;
    }

    const result = await runAiNuvioTurn({
      message,
      history,
      skill,
      memoryEnabled,
      memorySummary,
      state,
    });

    res.json(result);
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('AI Nuvio error:', errMsg);
    if (errMsg === 'MISSING_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'مفتاح Gemini API غير مُعد على الخادم. يرجى التحقق من إعدادات المفاتيح (Secrets).',
      });
      return;
    }
    if (errMsg === 'AI_TIMEOUT') {
      res.status(504).json({
        error: 'انتهت مهلة الاتصال بالمساعد الذكي. يرجى المحاولة مرة أخرى.',
      });
      return;
    }
    res.status(500).json({
      error: 'حدث خطأ أثناء معالجة طلب AI Nuvio.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nuvio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
