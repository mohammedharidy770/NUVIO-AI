import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const WORKSPACES_DIR = path.resolve(DATA_DIR, 'workspaces');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(WORKSPACES_DIR, { recursive: true });
}

async function atomicWriteJson(filePath: string, data: unknown) {
  const dir = path.dirname(filePath);
  const tmpPath = path.resolve(dir, `.tmp_${crypto.randomUUID()}.json`);
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmpPath, filePath);
}

export async function readUsers(): Promise<StoredUser[]> {
  await ensureDirs();
  try {
    const raw = await fs.readFile(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function writeUsers(users: StoredUser[]): Promise<void> {
  await ensureDirs();
  await atomicWriteJson(USERS_FILE, users);
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash: derived, salt: usedSalt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const bufA = Buffer.from(hash, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signSessionToken(user: { id: string; email: string; name: string }): string {
  const payload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): { id: string; email: string; name: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const bufA = Buffer.from(sig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null;
    if (Date.now() > payload.exp) return null;
    return {
      id: payload.sub,
      email: String(payload.email || ''),
      name: String(payload.name || ''),
    };
  } catch {
    return null;
  }
}

function getSafeWorkspacePath(userId: string): string {
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) {
    throw new Error('Invalid user identifier');
  }
  const target = path.resolve(WORKSPACES_DIR, `${safeId}.json`);
  if (!target.startsWith(WORKSPACES_DIR + path.sep)) {
    throw new Error('Invalid workspace path');
  }
  return target;
}

export async function readUserWorkspace(userId: string): Promise<Record<string, unknown> | null> {
  await ensureDirs();
  const target = getSafeWorkspacePath(userId);
  try {
    const raw = await fs.readFile(target, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function writeUserWorkspace(userId: string, state: Record<string, unknown>): Promise<void> {
  await ensureDirs();
  const target = getSafeWorkspacePath(userId);
  await atomicWriteJson(target, state);
}
