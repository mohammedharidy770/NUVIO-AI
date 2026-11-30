import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Compass,
  Droplets,
  Flame,
  Pause,
  Play,
  Plus,
  Sparkles,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { getGreeting, PRIORITY_LABELS, WEEKDAYS_SHORT } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import {
  formatClock,
  formatDuration,
  formatFullDate,
  getEffectiveTaskStatus,
  getLastNDaysKeys,
  getTodayKey,
} from '../../utils/dates';
import { computePrayerSchedule } from '../../utils/prayer';
import { SimpleBarChart } from '../ui/Charts';
import { AnimatedNumber, ProgressRing } from '../ui/MotionPrimitives';
import { Button, Card, EmptyState } from '../ui/Primitives';
import { UserAvatar } from '../ui/UserAvatar';

const HeroAstrolabe3D = lazy(() =>
  import('../three/HeroAstrolabe3D').then((m) => ({ default: m.HeroAstrolabe3D }))
);

export function DashboardView({
  onOpenNewTask,
  onReplayIntro,
}: {
  onOpenNewTask: () => void;
  onReplayIntro?: () => void;
}) {
  const {
    state,
    focusRemainingMs,
    setActiveSection,
    toggleCompleteTask,
    startFocus,
    pauseFocus,
    resumeFocus,
    addWaterLog,
    setHabitProgress,
    pushToast,
    authUser,
  } = useNuvio();

  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const today = getTodayKey();
  const [now, setNow] = useState(() => new Date());
  const [chartTab, setChartTab] = useState<'focus' | 'tasks'>('focus');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const displayName = state.settings.userName || authUser?.name || '';

  const taskStats = useMemo(() => {
    const completed = (state.taskCompletions || []).filter((entry) => entry.date === today).length;
    const todayTasks = state.tasks.filter((task) =>
      task.status !== 'completed' &&
      (task.startDate === today || task.dueDate === today || task.createdAt.slice(0, 10) === today)
    );
    const pending = todayTasks.filter((task) => task.status === 'pending' || task.status === 'in_progress').length;
    const overdue = state.tasks.filter((task) => getEffectiveTaskStatus(task, today) === 'overdue').length;
    const total = completed + todayTasks.length;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, overdue, rate };
  }, [state.tasks, state.taskCompletions, today]);

  const currentTask = useMemo(() => {
    const active = state.tasks.find((t) => t.status === 'in_progress');
    if (active) return active;
    const priorityRank = { urgent: 4, high: 3, medium: 2, low: 1 };
    return (
      [...state.tasks]
        .filter((t) => t.status !== 'completed')
        .sort((a, b) => priorityRank[b.priority] - priorityRank[a.priority])[0] || null
    );
  }, [state.tasks]);

  const todayWaterMl = useMemo(
    () => state.water.logs.filter((l) => l.date === today).reduce((s, l) => s + l.amountMl, 0),
    [state.water.logs, today]
  );
  const waterPct = Math.min(100, Math.round((todayWaterMl / Math.max(1, state.water.dailyTargetMl)) * 100));

  const weeklyChartData = useMemo(() => {
    const keys = getLastNDaysKeys(7);
    const focusBars = keys.map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      const dayIdx = new Date(y, m - 1, d).getDay();
      const mins = state.focusSessions
        .filter((s) => s.mode === 'pomodoro' && s.completedAt.slice(0, 10) === key)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      return {
        label: WEEKDAYS_SHORT[lang][dayIdx],
        value: Math.round((mins / 60) * 10) / 10,
      };
    });

    const taskBars = keys.map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      const dayIdx = new Date(y, m - 1, d).getDay();
      const count = (state.taskCompletions || []).filter((entry) => entry.date === key).length;
      return {
        label: WEEKDAYS_SHORT[lang][dayIdx],
        value: count,
      };
    });

    return { focusBars, taskBars };
  }, [state.focusSessions, state.taskCompletions, lang]);

  const prayerSummary = useMemo(
    () => computePrayerSchedule(state.prayer, now, lang),
    [state.prayer, now, lang]
  );

  const todayHabits = useMemo(() => {
    const wd = now.getDay();
    return state.habits.filter((h) => h.weekdays.includes(wd));
  }, [state.habits, now]);

  const liveClock = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const handleTimerToggle = () => {
    const ft = state.focusTimer;
    if (ft.isRunning) pauseFocus();
    else if (ft.pausedRemainingMs < ft.durationMs) resumeFocus();
    else startFocus(ft.mode);
  };

  const focusProgressPct =
    state.focusTimer.durationMs > 0
      ? Math.min(100, Math.max(0, ((state.focusTimer.durationMs - focusRemainingMs) / state.focusTimer.durationMs) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Minimal 3D Opening Hero Stage */}
      <Card elevated className="px-6 py-5 sm:px-8 sm:py-6 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 end-[-40px] w-72 h-72 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(220, 38, 38, 0.08), transparent 70%)',
          }}
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveSection('settings')}
                title={isAr ? 'الملف الشخصي' : 'Profile'}
                className="cursor-pointer rounded-full hover:scale-105 transition-transform shrink-0"
              >
                <UserAvatar src={state.settings.userAvatar} name={displayName} size="lg" />
              </button>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#111827] dark:text-[#f5f5f5]">
                  {getGreeting(lang, displayName)}
                </h2>
                <div className="flex flex-wrap items-center gap-2.5 mt-1" dir="ltr">
                  <span className="text-lg sm:text-xl font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444]">
                    {liveClock}
                  </span>
                  <span className="text-[#d1d5db] dark:text-[#404040]">·</span>
                  <span className="text-xs sm:text-sm text-[#4b5563] dark:text-[#a3a3a3] font-mono-tabular">
                    {formatFullDate(now, lang)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary" size="sm" onClick={onOpenNewTask}>
                <Plus className="w-4 h-4" />
                <span>{isAr ? 'مهمة جديدة' : 'New Task'}</span>
              </Button>
              {onReplayIntro && (
                <Button variant="secondary" size="sm" onClick={onReplayIntro}>
                  <Sparkles className="w-3.5 h-3.5 text-[#dc2626] dark:text-[#ef4444]" />
                  <span className="font-mono-tabular">3D</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex justify-center md:justify-end shrink-0">
            <Suspense fallback={<div className="w-[176px] h-[176px]" />}>
              <HeroAstrolabe3D
                theme={state.settings.theme}
                focusRunning={state.focusTimer.isRunning}
                completionRate={taskStats.rate}
                size={176}
              />
            </Suspense>
          </div>
        </div>
      </Card>

      {/* Row 1: Clean 3-Column Bento (Progress | Focus + Current Task | Hydration) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Daily Progress Circle */}
        <Card className="lg:col-span-4 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] flex items-center gap-2">
              <TrendingUp className="w-[18px] h-[18px] text-[#dc2626] dark:text-[#ef4444]" />
              <span>{isAr ? 'تقدم اليوم' : 'Daily Progress'}</span>
            </h3>
            <span className="text-xs font-mono-tabular text-[#6b7280] dark:text-[#737373]">
              {taskStats.completed} / {taskStats.total}
            </span>
          </div>

          <div className="flex justify-center py-3">
            <ProgressRing percentage={taskStats.rate} size={136} strokeWidth={8} accent="crimson">
              <span className="text-[28px] font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444]">
                <AnimatedNumber value={taskStats.rate} />%
              </span>
              <span className="text-xs text-[#4b5563] dark:text-[#a3a3a3]">
                {isAr ? 'مكتمل' : 'Done'}
              </span>
            </ProgressRing>
          </div>

          <div className="grid grid-cols-3 pt-4 border-t border-[#e5e7eb] dark:border-[#262626] text-center">
            <div>
              <span className="block text-xl font-bold font-mono-tabular text-[#10b981]">
                <AnimatedNumber value={taskStats.completed} />
              </span>
              <span className="text-xs text-[#6b7280] dark:text-[#737373]">
                {isAr ? 'مكتملة' : 'Done'}
              </span>
            </div>
            <div>
              <span className="block text-xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                <AnimatedNumber value={taskStats.pending} />
              </span>
              <span className="text-xs text-[#6b7280] dark:text-[#737373]">
                {isAr ? 'متبقية' : 'Pending'}
              </span>
            </div>
            <div>
              <span
                className={`block text-xl font-bold font-mono-tabular ${
                  taskStats.overdue > 0 ? 'text-[#dc2626] dark:text-[#ef4444]' : 'text-[#111827] dark:text-[#f5f5f5]'
                }`}
              >
                <AnimatedNumber value={taskStats.overdue} />
              </span>
              <span className="text-xs text-[#6b7280] dark:text-[#737373]">
                {isAr ? 'متأخرة' : 'Overdue'}
              </span>
            </div>
          </div>
        </Card>

        {/* Focus Timer & Current Task Spotlight */}
        <Card elevated className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] flex items-center gap-2">
              <Timer className="w-[18px] h-[18px] text-[#dc2626] dark:text-[#ef4444]" />
              <span>{isAr ? 'مؤقت التركيز' : 'Focus Timer'}</span>
            </h3>
            <span className="text-xs font-medium text-[#10b981]">
              {state.focusTimer.mode === 'pomodoro'
                ? isAr ? 'بومودورو' : 'Pomodoro'
                : state.focusTimer.mode === 'short_break'
                  ? isAr ? 'استراحة قصيرة' : 'Short Break'
                  : isAr ? 'استراحة طويلة' : 'Long Break'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <ProgressRing
              percentage={focusProgressPct}
              size={108}
              strokeWidth={7}
              accent={state.focusTimer.mode === 'pomodoro' ? 'crimson' : 'green'}
            >
              <div className="text-xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                {formatClock(focusRemainingMs)}
              </div>
            </ProgressRing>

            <div className="flex-1 flex flex-col gap-2">
              <Button variant="primary" size="sm" onClick={handleTimerToggle} className="w-full">
                {state.focusTimer.isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{state.focusTimer.isRunning ? (isAr ? 'إيقاف' : 'Pause') : isAr ? 'ابدأ الجلسة' : 'Start'}</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setActiveSection('focus')} className="w-full">
                {isAr ? 'فتح المؤقت' : 'Open Focus'}
              </Button>
            </div>
          </div>

          {/* Current Task Hairline Footer */}
          <div className="pt-3.5 border-t border-[#e5e7eb] dark:border-[#262626]">
            {currentTask ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] text-[#6b7280] dark:text-[#737373] block">
                    {isAr ? 'المهمة الحالية' : 'Current Task'}
                  </span>
                  <p className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] truncate">
                    {currentTask.title}
                  </p>
                  <span className="text-[11px] text-[#6b7280] dark:text-[#737373] font-mono-tabular">
                    {PRIORITY_LABELS[lang][currentTask.priority]} · {formatDuration(currentTask.estimatedDuration, lang)}
                    {currentTask.startTime ? ` · ${currentTask.startTime}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCompleteTask(currentTask.id)}
                  title={isAr ? 'إتمام المهمة' : 'Complete task'}
                  className="p-2 rounded-[10px] bg-[#10b981]/12 text-[#10b981] hover:bg-[#10b981] hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <EmptyState
                icon={<CheckCircle2 className="w-4 h-4" />}
                title={isAr ? 'لا توجد مهام نشطة' : 'No active task'}
                action={
                  <Button variant="secondary" size="sm" onClick={onOpenNewTask}>
                    {isAr ? 'إضافة مهمة' : 'Add Task'}
                  </Button>
                }
              />
            )}
          </div>
        </Card>

        {/* Focused Hydration Card */}
        <Card className="lg:col-span-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] flex items-center gap-2">
              <Droplets className="w-[18px] h-[18px] text-[#0ea5e9]" />
              <span>{isAr ? 'الترطيب اليوم' : 'Hydration'}</span>
            </h3>
            <button
              type="button"
              onClick={() => setActiveSection('water')}
              className="text-xs font-semibold text-[#0284c7] dark:text-[#38bdf8] hover:underline cursor-pointer"
            >
              {isAr ? 'التفاصيل' : 'Details'}
            </button>
          </div>

          <div className="space-y-3 py-2">
            <div className="flex items-baseline justify-between">
              <div className="font-mono-tabular">
                <span className="text-3xl font-bold text-[#0284c7] dark:text-[#38bdf8]">
                  {todayWaterMl}
                </span>
                <span className="text-xs text-[#6b7280] dark:text-[#737373] ms-1.5">
                  / {state.water.dailyTargetMl} ml
                </span>
              </div>
              <span className="text-sm font-bold font-mono-tabular text-[#0ea5e9]">{waterPct}%</span>
            </div>

            <div className="h-2.5 rounded-full bg-[#f3f4f6] dark:bg-[#1a1a1a] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0ea5e9] to-[#38bdf8] transition-all duration-500"
                style={{ width: `${waterPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#e5e7eb] dark:border-[#262626]">
            {[250, 500].map((ml) => (
              <Button
                key={ml}
                variant="secondary"
                size="sm"
                onClick={() => {
                  addWaterLog(ml, today);
                  pushToast(isAr ? `تمت إضافة ${ml} مل ماء` : `Added ${ml} ml water`, 'success');
                }}
              >
                <Droplets className="w-3.5 h-3.5 text-[#0ea5e9]" />
                <span className="font-mono-tabular">+{ml}ml</span>
              </Button>
            ))}
          </div>
        </Card>
      </div>

      {/* Row 2: Prayer Times + Tabbed Weekly Activity Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] flex items-center gap-2">
              <Compass className="w-[18px] h-[18px] text-[#dc2626] dark:text-[#ef4444]" />
              <span>{isAr ? 'مواقيت الصلاة' : 'Prayer Times'}</span>
            </h3>
            <button
              type="button"
              onClick={() => setActiveSection('prayer')}
              className="text-xs font-semibold text-[#dc2626] dark:text-[#ef4444] hover:underline cursor-pointer"
            >
              {isAr ? state.prayer.cityNameAr : state.prayer.cityNameEn}
            </button>
          </div>

          <div className="flex items-baseline justify-between mb-4 pb-3 border-b border-[#e5e7eb] dark:border-[#262626]">
            <div>
              <span className="text-xs text-[#6b7280] dark:text-[#737373] block">
                {isAr ? 'الصلاة القادمة' : 'Next Prayer'}
              </span>
              <span className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
                {isAr ? prayerSummary.nextPrayer.nameAr : prayerSummary.nextPrayer.nameEn} ·{' '}
                <span className="font-mono-tabular">{prayerSummary.nextPrayer.formattedTime}</span>
              </span>
            </div>
            <span className="text-sm font-mono-tabular font-bold text-[#dc2626] dark:text-[#ef4444]">
              -{prayerSummary.countdownText}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            {prayerSummary.items.map((p) => (
              <div
                key={p.key}
                className={`p-2.5 rounded-[10px] border transition-colors ${
                  p.isNext
                    ? 'border-[#dc2626] dark:border-[#ef4444] bg-[#dc2626]/10 text-[#dc2626] dark:text-[#ef4444]'
                    : 'border-[#e5e7eb] dark:border-[#262626] bg-[#fafafa] dark:bg-[#1a1a1a] text-[#4b5563] dark:text-[#a3a3a3]'
                }`}
              >
                <span className="block text-[11px] opacity-80">{isAr ? p.nameAr : p.nameEn}</span>
                <span className="font-mono-tabular font-semibold">{p.formattedTime}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5]">
              {isAr ? 'النشاط الأسبوعي' : 'Weekly Activity'}
            </h3>
            <div className="flex items-center gap-1 p-1 rounded-[10px] bg-[#f3f4f6] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] text-xs">
              <button
                type="button"
                onClick={() => setChartTab('focus')}
                className={`px-3 py-1 rounded-[7px] font-semibold transition-colors cursor-pointer ${
                  chartTab === 'focus'
                    ? 'bg-[#dc2626] dark:bg-[#ef4444] text-white'
                    : 'text-[#6b7280] dark:text-[#a3a3a3]'
                }`}
              >
                {isAr ? 'ساعات التركيز' : 'Focus Hours'}
              </button>
              <button
                type="button"
                onClick={() => setChartTab('tasks')}
                className={`px-3 py-1 rounded-[7px] font-semibold transition-colors cursor-pointer ${
                  chartTab === 'tasks'
                    ? 'bg-[#10b981] text-white'
                    : 'text-[#6b7280] dark:text-[#a3a3a3]'
                }`}
              >
                {isAr ? 'المهام المنجزة' : 'Completed Tasks'}
              </button>
            </div>
          </div>

          {chartTab === 'focus' ? (
            <SimpleBarChart
              data={weeklyChartData.focusBars}
              unit={isAr ? ' س' : 'h'}
              emptyText={isAr ? 'أكمل جلسات تركيز لعرض المخطط' : 'No focus data yet'}
            />
          ) : (
            <SimpleBarChart
              data={weeklyChartData.taskBars}
              colorClass="bg-gradient-to-t from-[#059669] to-[#10b981]"
              emptyText={isAr ? 'أكمل مهاماً لعرض المخطط' : 'No task data yet'}
            />
          )}
        </Card>
      </div>

      {/* Row 3: Compact Daily Habits Quick Check-off Strip */}
      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] flex items-center gap-2">
            <Flame className="w-[18px] h-[18px] text-[#f59e0b]" />
            <span>{isAr ? 'عادات اليوم' : "Today's Habits"}</span>
          </h3>
          <button
            type="button"
            onClick={() => setActiveSection('habits')}
            className="text-xs font-semibold text-[#dc2626] dark:text-[#ef4444] hover:underline cursor-pointer"
          >
            {isAr ? 'إدارة العادات' : 'Manage'}
          </button>
        </div>

        {todayHabits.length === 0 ? (
          <div className="flex items-center justify-between gap-3 py-1 text-xs text-[#6b7280] dark:text-[#737373]">
            <span>{isAr ? 'لا توجد عادات مجدولة لليوم' : 'No habits scheduled today'}</span>
            <Button variant="secondary" size="sm" onClick={() => setActiveSection('habits')}>
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'إضافة عادة' : 'Add Habit'}</span>
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {todayHabits.map((h) => {
              const val = h.logs[today] ?? 0;
              const done = val >= h.dailyTarget;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    const nextVal = done ? 0 : h.dailyTarget;
                    setHabitProgress(h.id, today, nextVal);
                    if (!done) {
                      pushToast(isAr ? `أنجزت: ${h.name}` : `Completed: ${h.name}`, 'success');
                    }
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-[10px] border text-xs font-semibold transition-all cursor-pointer ${
                    done
                      ? 'bg-[#10b981]/12 border-[#10b981]/35 text-[#10b981]'
                      : 'bg-[#fafafa] dark:bg-[#1a1a1a] border-[#e5e7eb] dark:border-[#262626] text-[#111827] dark:text-[#f5f5f5] hover:border-[#dc2626]/40 dark:hover:border-[#ef4444]/40'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-md flex items-center justify-center border ${
                      done
                        ? 'bg-[#10b981] border-[#10b981] text-white'
                        : 'border-[#d1d5db] dark:border-[#404040]'
                    }`}
                  >
                    {done && <Check className="w-3 h-3" />}
                  </span>
                  <span>{h.name}</span>
                  <span className="font-mono-tabular text-[11px] opacity-75">
                    {val}/{h.dailyTarget}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
