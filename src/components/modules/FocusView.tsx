import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Coffee, Headphones, Maximize2, Minimize2, Pause, Play, RotateCcw, Timer, Volume2, VolumeX } from 'lucide-react';
import { useNuvio } from '../../store/NuvioContext';
import type { FocusMode } from '../../types/nuvio';
import { focusAudioEngine, type SoundscapeId } from '../../utils/ambientAudio';
import { formatClock, formatDuration, getTodayKey } from '../../utils/dates';
import { NUVIO_EASE } from '../ui/MotionPrimitives';
import { Button, Card, EmptyState, SelectField } from '../ui/Primitives';

export function FocusView() {
  const {
    state,
    zenMode,
    setZenMode,
    focusRemainingMs,
    startFocus,
    pauseFocus,
    resumeFocus,
    resetFocus,
    switchFocusMode,
    setLinkedFocusTask,
  } = useNuvio();

  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const ft = state.focusTimer;
  const today = getTodayKey();

  const [soundId, setSoundId] = useState<SoundscapeId>(() => focusAudioEngine.getActive());
  const [soundVol, setSoundVol] = useState(0.25);

  useEffect(() => {
    focusAudioEngine.setVolume(soundVol);
  }, [soundVol]);

  const selectSound = (id: SoundscapeId) => {
    setSoundId(id);
    if (id === 'off') {
      focusAudioEngine.stop();
    } else {
      focusAudioEngine.start(id, soundVol);
    }
  };

  const activeTasks = state.tasks.filter((t) => t.status !== 'completed');
  const todaySessions = state.focusSessions.filter((s) => s.completedAt.slice(0, 10) === today);
  const totalFocusMins = state.focusSessions
    .filter((s) => s.mode === 'pomodoro')
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const totalBreakMins = state.focusSessions
    .filter((s) => s.mode !== 'pomodoro')
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const todayFocusCount = todaySessions.filter((s) => s.mode === 'pomodoro').length;
  const focusScore = Math.min(100, todayFocusCount * 25);

  const progressPct =
    ft.durationMs > 0 ? Math.min(100, Math.max(0, ((ft.durationMs - focusRemainingMs) / ft.durationMs) * 100)) : 0;

  const ringSize = 260;
  const strokeWidth = 7;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progressPct / 100) * circumference;

  const modes: Array<{ id: FocusMode; label: string; mins: number }> = [
    { id: 'pomodoro', label: isAr ? 'تركيز (بومودورو)' : 'Pomodoro', mins: state.settings.focusDurations.pomodoro },
    { id: 'short_break', label: isAr ? 'استراحة قصيرة' : 'Short Break', mins: state.settings.focusDurations.short_break },
    { id: 'long_break', label: isAr ? 'استراحة طويلة' : 'Long Break', mins: state.settings.focusDurations.long_break },
  ];

  const soundscapes: Array<{ id: SoundscapeId; label: string }> = [
    { id: 'off', label: isAr ? 'صامت' : 'Off' },
    { id: 'rain', label: isAr ? 'مطر هادئ' : 'Soft Rain' },
    { id: 'brown', label: isAr ? 'تركيز عميق' : 'Deep Brown' },
    { id: 'drone', label: isAr ? 'نغمة دافئة' : 'Warm Pad' },
  ];

  const handlePrimaryToggle = () => {
    if (ft.isRunning) {
      pauseFocus();
    } else if (ft.pausedRemainingMs < ft.durationMs) {
      resumeFocus();
    } else {
      startFocus(ft.mode);
    }
  };

  const accentHex = ft.mode === 'pomodoro' ? '#ef4444' : '#10b981';

  const linkedTaskObj = ft.linkedTaskId ? state.tasks.find((t) => t.id === ft.linkedTaskId) : null;

  return (
    <div className="space-y-6 w-full">
      <div className={zenMode ? 'max-w-2xl mx-auto w-full' : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch'}>
        {/* Main Immersive Focus Stage */}
        <Card elevated className={`${zenMode ? '' : 'lg:col-span-7'} relative overflow-hidden flex flex-col justify-between p-6 sm:p-8`}>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-700"
            style={{
              opacity: ft.isRunning ? 1 : 0.4,
              background:
                ft.mode === 'pomodoro'
                  ? 'radial-gradient(circle at 50% 45%, rgba(239, 68, 68, 0.12) 0%, rgba(185, 28, 28, 0.04) 45%, transparent 72%)'
                  : 'radial-gradient(circle at 50% 45%, rgba(16, 185, 129, 0.12) 0%, transparent 72%)',
            }}
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-1 p-1 rounded-[12px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626]">
              {modes.map((m) => {
                const active = ft.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => switchFocusMode(m.id)}
                    className={`relative px-3.5 py-1.5 rounded-[9px] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'text-[#4b5563] dark:text-[#a3a3a3] hover:text-[#111827] dark:hover:text-[#f5f5f5]'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="nuvioFocusMode"
                        transition={{ duration: 0.2, ease: NUVIO_EASE }}
                        className="absolute inset-0 rounded-[9px] bg-gradient-to-br from-[#ef4444] to-[#dc2626] shadow-[0_2px_10px_rgba(220,38,38,0.28)] pointer-events-none"
                      />
                    )}
                    <span className="relative z-10">{m.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono-tabular text-[#6b7280] dark:text-[#a3a3a3]">
                {Math.round(ft.durationMs / 60000)} {isAr ? 'دقيقة' : 'min'}
              </span>
              <button
                type="button"
                onClick={() => setZenMode(!zenMode)}
                title={zenMode ? (isAr ? 'خروج من وضع التركيز الكامل (Esc)' : 'Exit Zen Mode (Esc)') : isAr ? 'وضع التركيز الكامل' : 'Zen Mode'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] text-xs font-semibold border transition-colors cursor-pointer ${
                  zenMode
                    ? 'bg-[#dc2626] dark:bg-[#ef4444] text-white border-transparent'
                    : 'bg-[#f9fafb] dark:bg-[#1a1a1a] border-[#e5e7eb] dark:border-[#262626] text-[#4b5563] dark:text-[#a3a3a3] hover:text-[#111827] dark:hover:text-[#f5f5f5]'
                }`}
              >
                {zenMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span>{zenMode ? (isAr ? 'إنهاء Zen' : 'Exit Zen') : 'Zen'}</span>
              </button>
            </div>
          </div>

          {linkedTaskObj && (
            <div className="relative z-10 text-center mb-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#dc2626]/10 text-[#dc2626] dark:text-[#ef4444] text-xs font-semibold">
                <Timer className="w-3.5 h-3.5" />
                <span className="truncate max-w-[260px]">{linkedTaskObj.title}</span>
              </span>
            </div>
          )}

          <div className="relative z-10 flex flex-col items-center justify-center my-5">
            <div className="relative flex items-center justify-center mb-7" style={{ width: ringSize, height: ringSize }}>
              <svg width={ringSize} height={ringSize} className="-rotate-90">
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius + 10}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1}
                  strokeDasharray="2 8"
                  className="text-[#e5e7eb] dark:text-[#262626]"
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={strokeWidth}
                  className="text-[#f3f4f6] dark:text-[#1a1a1a]"
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke={accentHex}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="text-5xl sm:text-[56px] font-bold font-mono-tabular tracking-tight text-[#111827] dark:text-[#f5f5f5]">
                  {formatClock(focusRemainingMs)}
                </div>
                <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] mt-1.5">
                  {ft.isRunning
                    ? isAr ? 'جلسة نشطة' : 'Session active'
                    : ft.pausedRemainingMs < ft.durationMs
                      ? isAr ? 'متوقف مؤقتاً' : 'Paused'
                      : isAr ? 'جاهز للبدء' : 'Ready'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <Button variant="primary" size="lg" onClick={handlePrimaryToggle}>
                {ft.isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>
                  {ft.isRunning
                    ? isAr ? 'إيقاف مؤقت' : 'Pause'
                    : ft.pausedRemainingMs < ft.durationMs
                      ? isAr ? 'استئناف' : 'Resume'
                      : isAr ? 'بدء الجلسة' : 'Start Session'}
                </span>
              </Button>
              <Button variant="secondary" size="lg" onClick={resetFocus}>
                <RotateCcw className="w-4 h-4" />
                <span>{isAr ? 'إعادة ضبط' : 'Reset'}</span>
              </Button>
            </div>
          </div>

          <div className="relative z-10 pt-4 border-t border-[#e5e7eb] dark:border-[#262626] space-y-4">
            <SelectField
              label={isAr ? 'ربط الجلسة بمهمة' : 'Link Session to Task'}
              value={ft.linkedTaskId || ''}
              onChange={(e) => setLinkedFocusTask(e.target.value || null)}
            >
              <option value="">{isAr ? 'بدون مهمة محددة' : 'No specific task'}</option>
              {activeTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </SelectField>

            {/* Procedural Ambient Soundscapes Selector */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 text-xs text-[#4b5563] dark:text-[#a3a3a3]">
                <Headphones className="w-4 h-4 text-[#dc2626] dark:text-[#ef4444]" />
                <span className="font-semibold">{isAr ? 'أجواء صوتية:' : 'Soundscape:'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {soundscapes.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectSound(s.id)}
                    className={`px-2.5 py-1 rounded-[8px] text-xs font-medium border transition-colors cursor-pointer ${
                      soundId === s.id
                        ? 'bg-[#dc2626] dark:bg-[#ef4444] text-white border-transparent'
                        : 'bg-[#f9fafb] dark:bg-[#1a1a1a] border-[#e5e7eb] dark:border-[#262626] text-[#4b5563] dark:text-[#a3a3a3]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
                {soundId !== 'off' && (
                  <div className="flex items-center gap-1.5 ms-1">
                    {soundVol === 0 ? (
                      <VolumeX className="w-3.5 h-3.5 text-[#6b7280]" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[#dc2626] dark:text-[#ef4444]" />
                    )}
                    <input
                      type="range"
                      min={0.02}
                      max={0.5}
                      step={0.02}
                      value={soundVol}
                      onChange={(e) => setSoundVol(Number(e.target.value))}
                      className="w-16 accent-[#dc2626] dark:accent-[#ef4444] cursor-pointer"
                      aria-label={isAr ? 'مستوى الصوت' : 'Volume'}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Session Stats + Focus Grade (hidden in Zen Mode) */}
        {!zenMode && (
          <div className="lg:col-span-5 flex flex-col gap-4">
          <Card>
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] mb-4 flex items-center gap-2">
              <Timer className="w-[18px] h-[18px] text-[#dc2626] dark:text-[#ef4444]" />
              <span>{isAr ? 'إحصائيات التركيز' : 'Focus Statistics'}</span>
            </h3>
            <div className="grid grid-cols-3 gap-3 mb-5">
              <div className="p-3 rounded-[10px] bg-[#f3f4f6] dark:bg-[#1a1a1a] text-center">
                <span className="text-xl font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444] block">
                  {todayFocusCount}
                </span>
                <span className="text-[11px] text-[#6b7280] dark:text-[#737373]">
                  {isAr ? 'اليوم' : 'Today'}
                </span>
              </div>
              <div className="p-3 rounded-[10px] bg-[#f3f4f6] dark:bg-[#1a1a1a] text-center">
                <span className="text-xl font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444] block">
                  {formatDuration(totalFocusMins, lang)}
                </span>
                <span className="text-[11px] text-[#6b7280] dark:text-[#737373]">
                  {isAr ? 'إجمالي التركيز' : 'Total Focus'}
                </span>
              </div>
              <div className="p-3 rounded-[10px] bg-[#f3f4f6] dark:bg-[#1a1a1a] text-center">
                <span className="text-xl font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444] block">
                  {formatDuration(totalBreakMins, lang)}
                </span>
                <span className="text-[11px] text-[#6b7280] dark:text-[#737373]">
                  {isAr ? 'الاستراحات' : 'Breaks'}
                </span>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[#e5e7eb] dark:border-[#262626]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#4b5563] dark:text-[#a3a3a3]">
                  {isAr ? 'تقييم التركيز اليومي' : 'Daily Focus Grade'}
                </span>
                <span className="text-lg font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444]">
                  {focusScore}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#f3f4f6] dark:bg-[#1a1a1a] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#b91c1c] to-[#f87171] transition-all duration-500"
                  style={{ width: `${focusScore}%` }}
                />
              </div>
            </div>
          </Card>

          <Card className="flex-1 flex flex-col">
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] mb-3">
              {isAr ? 'سجل الجلسات المكتملة' : 'Completed Session History'}
            </h3>
            {state.focusSessions.length === 0 ? (
              <EmptyState
                icon={<Timer className="w-5 h-5" />}
                title={isAr ? 'لا توجد جلسات مكتملة بعد' : 'No completed sessions yet'}
              />
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto divide-y divide-[#e5e7eb] dark:divide-[#262626]">
                {state.focusSessions.slice(0, 15).map((s) => (
                  <div key={s.id} className="pt-2 first:pt-0 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {s.mode === 'pomodoro' ? (
                        <Timer className="w-3.5 h-3.5 text-[#dc2626] dark:text-[#ef4444] shrink-0" />
                      ) : (
                        <Coffee className="w-3.5 h-3.5 text-[#10b981] shrink-0" />
                      )}
                      <span className="truncate text-[#111827] dark:text-[#f5f5f5] font-semibold">
                        {s.taskTitle ||
                          (s.mode === 'pomodoro'
                            ? isAr ? 'جلسة تركيز' : 'Focus Session'
                            : isAr ? 'استراحة' : 'Break')}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[#6b7280] dark:text-[#737373] shrink-0">
                      {formatDuration(s.durationMinutes, lang)} ·{' '}
                      {new Date(s.completedAt).toLocaleTimeString(isAr ? 'ar-u-nu-latn' : 'en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
        )}
      </div>
    </div>
  );
}
