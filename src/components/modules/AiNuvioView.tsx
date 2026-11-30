import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  MessageSquarePlus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DEFAULT_AI_MEMORY } from '../../store/initialState';
import { supabase } from '../../lib/supabase';
import { useNuvio } from '../../store/NuvioContext';
import type { AiExecutedAction, AiSkillId } from '../../types/nuvio';
import { createId } from '../../utils/dates';
import { NUVIO_EASE } from '../ui/MotionPrimitives';
import { Button, Modal, SelectField, ToggleSwitch } from '../ui/Primitives';

const AiNuvioCore3D = lazy(() =>
  import('../three/AiNuvioCore3D').then((m) => ({ default: m.AiNuvioCore3D }))
);

interface PendingConfirmation {
  actionId: string;
  toolName: string;
  summary: string;
  args: Record<string, unknown>;
}

const EXAMPLE_PROMPTS_AR = [
  'اعمل مهمة جديدة لمذاكرة الفيزياء ساعتين بكرة.',
  'ضيف مهمة مذاكرة ساعتين، واعمل عادة قراءة يومية، وسجل شرب كوبين مياه.',
  'ابدأ مؤقت تركيز لمدة 45 دقيقة.',
  'وريني تقرير الأسبوع وإيه أهم حاجة أعملها النهارده؟',
];

const EXAMPLE_PROMPTS_EN = [
  'Create a new task to study Physics for 2 hours tomorrow.',
  'Add a 2-hour study task, create a daily reading habit, and log 2 cups of water.',
  'Start a 45-minute focus timer.',
  'Show me my weekly report and top priority today.',
];

export function AiNuvioView() {
  const {
    state,
    createAiConversation,
    selectAiConversation,
    deleteAiConversation,
    clearActiveAiConversation,
    appendAiMessage,
    updateAiConfig,
    executeToolAction,
    pushToast,
  } = useNuvio();

  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const isDark = state.settings.theme === 'dark';

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [coreStatus, setCoreStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState(state.ai.memorySummary);
  const [pendingConfirms, setPendingConfirms] = useState<PendingConfirmation[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const executedIdsRef = useRef<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeConv = useMemo(
    () =>
      state.ai.conversations.find((c) => c.id === state.ai.activeConversationId) ||
      state.ai.conversations[0],
    [state.ai.conversations, state.ai.activeConversationId]
  );

  useEffect(() => {
    setMemoryDraft(state.ai.memorySummary);
  }, [state.ai.memorySummary, settingsOpen]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeConv?.messages.length, loading, pendingConfirms.length]);

  const setTransientStatus = (next: 'success' | 'error') => {
    setCoreStatus(next);
    setTimeout(() => setCoreStatus('idle'), 2400);
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(msgId);
      setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 1500);
    } catch {
      pushToast(isAr ? 'تعذر نسخ النص' : 'Failed to copy text', 'error');
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading || !activeConv) return;

    if (!textOverride) setInput('');

    const userMsg = {
      id: createId('msg'),
      role: 'user' as const,
      content: text,
      timestamp: new Date().toISOString(),
    };
    appendAiMessage(activeConv.id, userMsg);
    setLoading(true);
    setCoreStatus('processing');

    try {
      // Keep only recent conversational context. The full AI conversation archive
      // is already stored in the app state and must never be duplicated in each API request.
      const historyPayload = activeConv.messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content.slice(-1800),
      }));
      const aiRequestState = {
        ...state,
        ai: {
          activeSkill: state.ai.activeSkill,
          memoryEnabled: state.ai.memoryEnabled,
          memorySummary: '',
          activeConversationId: '',
          conversations: [],
        },
      };

      const { data, error } = await supabase.functions.invoke('nuvio-ai-chat', {
        body: {
          message: text,
          history: historyPayload,
          skill: state.ai.activeSkill,
          memoryEnabled: state.ai.memoryEnabled,
          memorySummary: state.ai.memoryEnabled ? state.ai.memorySummary.slice(0, 1800) : '',
          state: aiRequestState,
        },
      });

      if (error) {
        console.error('AI Nuvio request failed:', error);
        let serverMessage = '';
        try {
          const response = (error as { context?: Response }).context;
          if (response) {
            const payload = await response.clone().json();
            serverMessage = String(payload?.error || '');
          }
        } catch {
          // Keep the user-facing fallback if the response is not JSON.
        }
        appendAiMessage(activeConv.id, {
          id: createId('msg'),
          role: 'assistant',
          content: serverMessage || (isAr ? 'تعذر الاتصال بخدمة AI Nuvio. حاول مرة أخرى.' : 'Unable to reach AI Nuvio. Please try again.'),
          timestamp: new Date().toISOString(),
          error: true,
        });
        setTransientStatus('error');
        return;
      }

      const appliedActions: AiExecutedAction[] = [];
      if (Array.isArray(data.executedActions)) {
        for (const act of data.executedActions) {
          if (executedIdsRef.current.has(act.actionId)) continue;
          executedIdsRef.current.add(act.actionId);
          const outcome = executeToolAction(act.toolName, act.args || {});
          appliedActions.push({
            actionId: act.actionId,
            toolName: act.toolName,
            summary: outcome.summary || act.summary,
            status: outcome.ok ? 'executed' : 'error',
            args: act.args || {},
          });
        }
      }

      if (Array.isArray(data.pendingConfirmations) && data.pendingConfirmations.length > 0) {
        setPendingConfirms((prev) => [...prev, ...data.pendingConfirmations]);
      }

      appendAiMessage(activeConv.id, {
        id: createId('msg'),
        role: 'assistant',
        content: data.reply || '',
        timestamp: new Date().toISOString(),
        actions: appliedActions.length > 0 ? appliedActions : undefined,
      });
      setTransientStatus('success');
    } catch {
      appendAiMessage(activeConv.id, {
        id: createId('msg'),
        role: 'assistant',
        content: isAr
          ? 'حدث خطأ في الشبكة أثناء التواصل مع المساعد الذكي.'
          : 'Network error while communicating with AI Nuvio.',
        timestamp: new Date().toISOString(),
        error: true,
      });
      setTransientStatus('error');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAction = (conf: PendingConfirmation, approve: boolean) => {
    setPendingConfirms((prev) => prev.filter((c) => c.actionId !== conf.actionId));
    if (!activeConv) return;
    if (!approve) {
      appendAiMessage(activeConv.id, {
        id: createId('msg'),
        role: 'assistant',
        content: isAr ? `تم إلغاء الإجراء: ${conf.summary}` : `Cancelled: ${conf.summary}`,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (executedIdsRef.current.has(conf.actionId)) return;
    executedIdsRef.current.add(conf.actionId);
    const outcome = executeToolAction(conf.toolName, conf.args);
    appendAiMessage(activeConv.id, {
      id: createId('msg'),
      role: 'assistant',
      content: outcome.summary,
      timestamp: new Date().toISOString(),
      actions: [
        {
          actionId: conf.actionId,
          toolName: conf.toolName,
          summary: outcome.summary,
          status: outcome.ok ? 'executed' : 'error',
          args: conf.args,
        },
      ],
    });
    pushToast(outcome.summary, outcome.ok ? 'success' : 'error');
    setTransientStatus(outcome.ok ? 'success' : 'error');
  };

  const skillOptions: Array<{ id: AiSkillId; labelAr: string; labelEn: string }> = [
    { id: 'planning', labelAr: 'التخطيط والتنظيم', labelEn: 'Planning & Organization' },
    { id: 'study', labelAr: 'مدرب المذاكرة', labelEn: 'Study Coach' },
    { id: 'writing', labelAr: 'الكتابة والتحرير', labelEn: 'Writing & Editing' },
    { id: 'expert', labelAr: 'خبير تطبيق Nuvio', labelEn: 'Nuvio App Expert' },
  ];

  const examples = isAr ? EXAMPLE_PROMPTS_AR : EXAMPLE_PROMPTS_EN;

  const isEmptyConv = !activeConv || activeConv.messages.length === 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[calc(100vh-8.5rem)]">
      {/* Cohesive AI History Sidebar */}
      <div className="lg:col-span-3 rounded-[16px] border border-[#e5e7eb] dark:border-[#1c1e24] bg-[#fafafa] dark:bg-[#090a0c] flex flex-col gap-3 p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e5e7eb] dark:border-[#1c1e24]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-gradient-to-br from-[#e52b2b] to-[#c91f25] text-white flex items-center justify-center shadow-[0_4px_14px_rgba(229,43,43,0.35)]">
              <Bot className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm text-[#111827] dark:text-[#f5f5f5]">AI Nuvio</span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title={isAr ? 'إعدادات الذكاء والذاكرة' : 'AI Settings & Memory'}
            className="p-1.5 rounded-lg text-[#6b7280] dark:text-[#a3a3a3] hover:bg-[#f3f4f6] dark:hover:bg-[#1a1a1a] cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        <Button variant="ai" size="sm" className="w-full" onClick={createAiConversation}>
          <MessageSquarePlus className="w-4 h-4" />
          <span>{isAr ? 'محادثة جديدة' : 'New Conversation'}</span>
        </Button>

        <div className="flex-1 overflow-y-auto space-y-1 max-h-56 lg:max-h-none">
          {state.ai.conversations.map((conv) => (
            <div
              key={conv.id}
              className={`group flex items-center justify-between gap-1 rounded-[10px] px-2.5 py-2 text-xs transition-colors ${
                conv.id === activeConv?.id
                  ? 'bg-[#dc2626]/12 dark:bg-[#ef4444]/15 text-[#dc2626] dark:text-[#ef4444] font-semibold'
                  : 'text-[#4b5563] dark:text-[#a3a3a3] hover:bg-[#f3f4f6] dark:hover:bg-[#141414]'
              }`}
            >
              <button
                type="button"
                onClick={() => selectAiConversation(conv.id)}
                className="flex-1 text-start truncate cursor-pointer"
              >
                {conv.title}
              </button>
              <button
                type="button"
                onClick={() => deleteAiConversation(conv.id)}
                aria-label="Delete conversation"
                className="opacity-60 hover:opacity-100 p-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-[#e5e7eb] dark:border-[#1c1e24] space-y-2">
          <SelectField
            label={isAr ? 'المهارة النشطة' : 'Active Skill'}
            value={state.ai.activeSkill}
            onChange={(e) => updateAiConfig({ activeSkill: e.target.value as AiSkillId })}
          >
            {skillOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {isAr ? s.labelAr : s.labelEn}
              </option>
            ))}
          </SelectField>
        </div>
      </div>

      {/* Main Cohesive Chat Stage */}
      <div className="lg:col-span-9 rounded-[16px] border border-[#e5e7eb] dark:border-[#1c1e24] bg-white dark:bg-[#0b0c0e] flex flex-col overflow-hidden h-[68vh] lg:h-[calc(100vh-8.5rem)] relative shadow-[0_1px_3px_rgba(17,24,39,0.05)] dark:shadow-[0_4px_20px_rgba(0,0,0,0.45)]">
        {/* Subtle Top Crimson Radial Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 70% 100% at 50% 0%, rgba(220, 38, 38, 0.07), transparent 70%)'
              : 'radial-gradient(ellipse 70% 100% at 50% 0%, rgba(220, 38, 38, 0.04), transparent 70%)',
          }}
        />

        {/* Header with interactive 3D Reactor Core (hidden when empty state core is displayed) */}
        <div className="relative z-10 px-4 py-2.5 border-b border-[#e5e7eb] dark:border-[#1c1e24] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {!isEmptyConv && (
              <Suspense fallback={<div className="w-[52px] h-[52px] rounded-xl bg-[#ef4444]/10 shrink-0" />}>
                <AiNuvioCore3D status={coreStatus} size={52} />
              </Suspense>
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] truncate">
                {activeConv?.title}
              </h2>
              <p className="text-[11px] text-[#6b7280] dark:text-[#a3a3a3]">
                {isAr
                  ? `المهارة: ${skillOptions.find((s) => s.id === state.ai.activeSkill)?.labelAr} · الذاكرة: ${state.ai.memoryEnabled ? 'مفعلة' : 'معطلة'}`
                  : `Skill: ${skillOptions.find((s) => s.id === state.ai.activeSkill)?.labelEn} · Memory: ${state.ai.memoryEnabled ? 'On' : 'Off'}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button variant="ghost" size="sm" onClick={clearActiveAiConversation}>
              <Eraser className="w-4 h-4" />
              <span className="hidden sm:inline">{isAr ? 'مسح المحادثة' : 'Clear'}</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setSettingsOpen(true)}>
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden sm:inline">{isAr ? 'الإعدادات' : 'Settings'}</span>
            </Button>
          </div>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {isEmptyConv && (
            <div className="py-5 max-w-2xl mx-auto text-center space-y-5">
              {/* Showcase 7-Part Custom-GLSL Plasma Reactor Core */}
              <div className="flex justify-center">
                <Suspense fallback={<div className="w-32 h-32 rounded-2xl bg-[#ef4444]/10" />}>
                  <AiNuvioCore3D status={coreStatus} size={128} />
                </Suspense>
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
                  {isAr ? 'AI Nuvio' : 'AI Nuvio'}
                </h3>
                <p className="text-xs text-[#6b7280] dark:text-[#a3a3a3] mt-1 max-w-md mx-auto">
                  {isAr
                    ? 'اكتب طلبك لتنفيذ المهام أو التركيز أو التقارير مباشرة.'
                    : 'Manage tasks, focus sessions, and reports directly.'}
                </p>
              </div>

              {/* 2x2 Prompt Suggestion Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-start">
                {examples.map((ex, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => sendMessage(ex)}
                    className="group p-3.5 rounded-[12px] border border-[#e5e7eb] dark:border-[#1c1e24] bg-[#f9fafb] dark:bg-[#111317] hover:border-[#dc2626]/50 dark:hover:border-[#ef4444]/50 text-xs text-[#4b5563] dark:text-[#a3a3a3] hover:text-[#111827] dark:hover:text-[#f5f5f5] transition-all cursor-pointer text-start flex items-start gap-2.5"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#dc2626] dark:text-[#ef4444] shrink-0 mt-0.5 opacity-80 group-hover:opacity-100" />
                    <span className="leading-relaxed">{ex}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeConv?.messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: NUVIO_EASE }}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`group relative max-w-[85%] rounded-[14px] px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-br from-[#e52b2b] to-[#c91f25] text-white font-medium shadow-[0_6px_18px_rgba(229,43,43,0.22)]'
                    : msg.error
                      ? 'bg-[#ef4444]/10 border border-[#ef4444]/35 text-[#dc2626] dark:text-[#f87171]'
                      : 'bg-[#f9fafb] dark:bg-[#111317] text-[#111827] dark:text-[#f5f5f5] border border-[#e5e7eb] dark:border-[#1c1e24]'
                }`}
              >
                {msg.content}

                {msg.role === 'assistant' && msg.content && (
                  <div className="mt-2 pt-2 border-t border-[#e5e7eb]/70 dark:border-[#1c1e24] flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5] cursor-pointer transition-colors"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-[#10b981]" />
                          <span className="text-[#10b981]">{isAr ? 'تم النسخ' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>{isAr ? 'نسخ' : 'Copy'}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#e5e7eb]/70 dark:border-[#1c1e24] space-y-1.5">
                    <span className="block text-[11px] font-semibold text-[#6b7280] dark:text-[#a3a3a3]">
                      {isAr ? 'الإجراءات المنفذة:' : 'Executed Actions:'}
                    </span>
                    {msg.actions.map((act) => (
                      <div key={act.actionId} className="flex items-center gap-1.5 text-xs text-[#10b981]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{act.summary}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}

          {pendingConfirms.map((conf) => (
            <motion.div
              key={conf.actionId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="max-w-md rounded-[12px] border border-[#ef4444]/45 bg-[#ef4444]/10 p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-[#dc2626] dark:text-[#f87171] text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{conf.summary}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="danger" size="sm" onClick={() => handleConfirmAction(conf, true)}>
                  {isAr ? 'تأكيد التنفيذ' : 'Confirm'}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleConfirmAction(conf, false)}>
                  {isAr ? 'إلغاء' : 'Cancel'}
                </Button>
              </div>
            </motion.div>
          ))}

          {loading && (
            <div className="flex items-start">
              <div className="rounded-[12px] px-4 py-2.5 text-xs bg-[#f9fafb] dark:bg-[#111317] text-[#6b7280] dark:text-[#a3a3a3] border border-[#e5e7eb] dark:border-[#1c1e24] flex items-center gap-2.5">
                <span className="inline-flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ef4444] animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ef4444] animate-bounce" style={{ animationDelay: '120ms' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#dc2626] animate-bounce" style={{ animationDelay: '240ms' }} />
                </span>
                <span>{isAr ? 'AI Nuvio يفكر وينفذ...' : 'AI Nuvio is processing...'}</span>
              </div>
            </div>
          )}
        </div>

        {/* Crimson-focused Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="relative z-10 p-3.5 border-t border-[#e5e7eb] dark:border-[#1c1e24] bg-[#fafafa] dark:bg-[#090a0c] flex items-center gap-2.5"
        >
          <input
            type="text"
            dir="auto"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isAr
                ? 'اكتب أمرك هنا...'
                : 'Type your command here...'
            }
            className="flex-1 rounded-[12px] bg-white dark:bg-[#111317] border border-[#e5e7eb] dark:border-[#1c1e24] px-3.5 py-2.5 text-sm text-[#111827] dark:text-[#f5f5f5] placeholder:text-[#6b7280] dark:placeholder:text-[#737373] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444] focus:shadow-[0_0_0_3px_rgba(239,68,68,0.12)] transition-all"
          />
          <Button type="submit" variant="ai" disabled={loading || !input.trim()}>
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{isAr ? 'إرسال' : 'Send'}</span>
          </Button>
        </form>
      </div>

      {/* AI Memory & Skills Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={isAr ? 'إعدادات AI Nuvio والذاكرة' : 'AI Nuvio Settings & Memory'}
      >
        <div className="space-y-4 text-sm">
          <SelectField
            label={isAr ? 'المهارة الافتراضية' : 'Active Skill'}
            value={state.ai.activeSkill}
            onChange={(e) => updateAiConfig({ activeSkill: e.target.value as AiSkillId })}
          >
            {skillOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {isAr ? s.labelAr : s.labelEn}
              </option>
            ))}
          </SelectField>

          <ToggleSwitch
            checked={state.ai.memoryEnabled}
            onChange={(checked) => updateAiConfig({ memoryEnabled: checked })}
            label={isAr ? 'تفعيل الذاكرة الاختيارية' : 'Enable Optional Memory'}
          />

          <label className="block space-y-1.5">
            <span className="block text-xs font-medium text-[#4b5563] dark:text-[#a3a3a3]">
              {isAr ? 'ملخص الذاكرة' : 'Memory Summary'}
            </span>
            <textarea
              rows={4}
              value={memoryDraft}
              onChange={(e) => setMemoryDraft(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: أفضل جلسات تركيز 45 دقيقة...'
                  : 'e.g., I prefer 45-minute focus blocks...'
              }
              className="w-full rounded-[10px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] p-3 text-xs text-[#111827] dark:text-[#f5f5f5] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#e5e7eb] dark:border-[#262626]">
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMemoryDraft('');
                  updateAiConfig({ memorySummary: '' });
                  pushToast(isAr ? 'تم مسح الذاكرة' : 'Memory cleared', 'info');
                }}
              >
                {isAr ? 'مسح الذاكرة' : 'Clear Memory'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMemoryDraft(DEFAULT_AI_MEMORY);
                  updateAiConfig({
                    activeSkill: 'planning',
                    memoryEnabled: false,
                    memorySummary: DEFAULT_AI_MEMORY,
                  });
                  pushToast(isAr ? 'تمت استعادة الإعدادات الافتراضية' : 'Defaults restored', 'info');
                }}
              >
                {isAr ? 'الافتراضي' : 'Restore Defaults'}
              </Button>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                updateAiConfig({ memorySummary: memoryDraft });
                pushToast(isAr ? 'تم حفظ الذاكرة' : 'Memory saved', 'success');
                setSettingsOpen(false);
              }}
            >
              {isAr ? 'حفظ' : 'Save'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
