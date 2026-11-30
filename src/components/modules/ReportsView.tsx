import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { BarChart3 } from 'lucide-react';
import { useNuvio } from '../../store/NuvioContext';
import {
  addDays,
  formatDuration,
  getEffectiveTaskStatus,
  getLastNDaysKeys,
  getTodayKey,
} from '../../utils/dates';
import { ActivityHeatmap, SimpleBarChart, TrendLineChart } from '../ui/Charts';
import { AnimatedNumber, NUVIO_EASE, ProgressRing } from '../ui/MotionPrimitives';
import { Card, EmptyState, InputField } from '../ui/Primitives';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export function ReportsView() {
  const { state } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const today = getTodayKey();

  const [period, setPeriod] = useState<ReportPeriod>('weekly');
  const [customStart, setCustomStart] = useState(addDays(today, -13));
  const [customEnd, setCustomEnd] = useState(today);

  const dateKeys = useMemo(() => {
    if (period === 'daily') return [today];
    if (period === 'weekly') return getLastNDaysKeys(7);
    if (period === 'monthly') return getLastNDaysKeys(30);

    const keys: string[] = [];
    let cursor = customStart <= customEnd ? customStart : customEnd;
    const end = customStart <= customEnd ? customEnd : customStart;
    while (cursor <= end && keys.length < 60) {
      keys.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return keys.length > 0 ? keys : [today];
  }, [period, customStart, customEnd, today]);

  const metrics = useMemo(() => {
    const keySet = new Set(dateKeys);
    const activeTasksInRange = state.tasks.filter((task) =>
      task.status !== 'completed' &&
      [task.createdAt.slice(0, 10), task.startDate, task.dueDate].some((date) => date && keySet.has(date))
    );
    const completedTasks = (state.taskCompletions || []).filter((entry) => keySet.has(entry.date));
    const totalTasksInRange = activeTasksInRange.length + completedTasks.length;
    const overdueTasks = state.tasks.filter((t) => getEffectiveTaskStatus(t, today) === 'overdue');
    const pendingTasks = state.tasks.filter((t) => {
      const eff = getEffectiveTaskStatus(t, today);
      return eff === 'pending' || eff === 'in_progress';
    });

    const focusInRange = state.focusSessions.filter(
      (s) => s.mode === 'pomodoro' && keySet.has(s.completedAt.slice(0, 10))
    );
    const totalFocusMins = focusInRange.reduce((a, b) => a + b.durationMinutes, 0);
    const avgFocusMins = focusInRange.length ? Math.round(totalFocusMins / focusInRange.length) : 0;
    const completionPct =
      totalTasksInRange > 0 ? Math.round((completedTasks.length / totalTasksInRange) * 100) : 0;

    return {
      totalTasks: totalTasksInRange,
      completedCount: completedTasks.length,
      pendingCount: pendingTasks.length,
      overdueCount: overdueTasks.length,
      completionPct,
      totalFocusHours: Math.round((totalFocusMins / 60) * 10) / 10,
      totalFocusMins,
      avgFocusMins,
      focusSessionsCount: focusInRange.length,
    };
  }, [state.tasks, state.taskCompletions, state.focusSessions, dateKeys, today]);

  const charts = useMemo(() => {
    const sliceKeys = dateKeys.slice(-14);
    const focusBars = sliceKeys.map((k) => {
      const mins = state.focusSessions
        .filter((s) => s.mode === 'pomodoro' && s.completedAt.slice(0, 10) === k)
        .reduce((a, b) => a + b.durationMinutes, 0);
      return { label: k.slice(5), value: Math.round((mins / 60) * 10) / 10 };
    });

    const completedBars = sliceKeys.map((k) => ({
      label: k.slice(5),
      value: (state.taskCompletions || []).filter((entry) => entry.date === k).length,
    }));

    const activityTrend = sliceKeys.map((k) => {
      const completed = (state.taskCompletions || []).filter((entry) => entry.date === k).length;
      const sessions = state.focusSessions.filter((s) => s.mode === 'pomodoro' && s.completedAt.slice(0, 10) === k).length;
      const habits = state.habits.filter((h) => (h.logs[k] ?? 0) >= h.dailyTarget).length;
      return { label: k.slice(5), value: completed + sessions + habits };
    });

    const heatmap30 = getLastNDaysKeys(30).map((k) => {
      const completed = (state.taskCompletions || []).filter((entry) => entry.date === k).length;
      const sessions = state.focusSessions.filter((s) => s.mode === 'pomodoro' && s.completedAt.slice(0, 10) === k).length;
      const habits = state.habits.filter((h) => (h.logs[k] ?? 0) >= h.dailyTarget).length;
      return { date: k, count: completed + sessions + habits };
    });

    return { focusBars, completedBars, activityTrend, heatmap30 };
  }, [dateKeys, state.focusSessions, state.taskCompletions, state.habits]);

  const monthlyComparison = useMemo(() => {
    const thisMonthPrefix = today.slice(0, 7);
    const dt = new Date();
    dt.setMonth(dt.getMonth() - 1);
    const prevMonthPrefix = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;

    const thisTasks = (state.taskCompletions || []).filter((entry) => entry.date.startsWith(thisMonthPrefix)).length;
    const prevTasks = (state.taskCompletions || []).filter((entry) => entry.date.startsWith(prevMonthPrefix)).length;
    const thisFocus = state.focusSessions
      .filter((s) => s.mode === 'pomodoro' && s.completedAt.startsWith(thisMonthPrefix))
      .reduce((a, b) => a + b.durationMinutes, 0);
    const prevFocus = state.focusSessions
      .filter((s) => s.mode === 'pomodoro' && s.completedAt.startsWith(prevMonthPrefix))
      .reduce((a, b) => a + b.durationMinutes, 0);

    return { thisTasks, prevTasks, thisFocus, prevFocus };
  }, [state.taskCompletions, state.focusSessions, today]);

  const hasAnyData =
    state.tasks.length > 0 || (state.taskCompletions || []).length > 0 || state.focusSessions.length > 0 || state.habits.length > 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
          {isAr ? 'التقارير والتحليلات' : 'Reports & Analytics'}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-[12px] bg-[#f9fafb] dark:bg-[#111111] border border-[#e5e7eb] dark:border-[#262626]">
            {(['daily', 'weekly', 'monthly', 'custom'] as ReportPeriod[]).map((p) => {
              const active = period === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`relative px-3 py-1.5 rounded-[9px] text-xs font-semibold cursor-pointer transition-colors ${
                    active ? 'text-white' : 'text-[#4b5563] dark:text-[#a3a3a3]'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="nuvioReportPeriod"
                      transition={{ duration: 0.2, ease: NUVIO_EASE }}
                      className="absolute inset-0 rounded-[9px] bg-gradient-to-br from-[#ef4444] to-[#dc2626] pointer-events-none"
                    />
                  )}
                  <span className="relative z-10">
                    {p === 'daily'
                      ? isAr ? 'يومي' : 'Daily'
                      : p === 'weekly'
                        ? isAr ? 'أسبوعي' : 'Weekly'
                        : p === 'monthly'
                          ? isAr ? 'شهري' : 'Monthly'
                          : isAr ? 'مخصص' : 'Custom'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {period === 'custom' && (
        <Card className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <InputField
            type="date"
            label={isAr ? 'من تاريخ' : 'From'}
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
          />
          <InputField
            type="date"
            label={isAr ? 'إلى تاريخ' : 'To'}
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
          />
        </Card>
      )}

      {!hasAnyData ? (
        <EmptyState
          icon={<BarChart3 className="w-5 h-5" />}
          title={isAr ? 'لا توجد بيانات تحليلية بعد' : 'No analytics data yet'}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block mb-1">
                {isAr ? 'إجمالي المهام في الفترة' : 'Tasks in Period'}
              </span>
              <span className="text-2xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                <AnimatedNumber value={metrics.totalTasks} />
              </span>
              <span className="text-xs text-[#10b981] font-semibold block mt-1">
                {isAr
                  ? `مكتملة: ${metrics.completedCount} (${metrics.completionPct}%)`
                  : `Done: ${metrics.completedCount} (${metrics.completionPct}%)`}
              </span>
            </Card>
            <Card>
              <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block mb-1">
                {isAr ? 'قيد التنفيذ / متأخرة' : 'Pending / Overdue'}
              </span>
              <span className="text-2xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                <AnimatedNumber value={metrics.pendingCount} /> /{' '}
                <span className="text-[#dc2626] dark:text-[#ef4444]">{metrics.overdueCount}</span>
              </span>
              <span className="text-xs text-[#6b7280] dark:text-[#737373] block mt-1">
                {isAr ? 'الحالة الحالية للمهام' : 'Current backlog'}
              </span>
            </Card>
            <Card>
              <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block mb-1">
                {isAr ? 'ساعات التركيز' : 'Focus Hours'}
              </span>
              <span className="text-2xl font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444]">
                {metrics.totalFocusHours} {isAr ? 'س' : 'h'}
              </span>
              <span className="text-xs text-[#6b7280] dark:text-[#737373] block mt-1">
                {metrics.focusSessionsCount} {isAr ? 'جلسات' : 'sessions'}
              </span>
            </Card>
            <Card>
              <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block mb-1">
                {isAr ? 'متوسط مدة الجلسة' : 'Avg Focus Duration'}
              </span>
              <span className="text-2xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                {formatDuration(metrics.avgFocusMins, lang)}
              </span>
              <span className="text-xs text-[#6b7280] dark:text-[#737373] block mt-1">
                {isAr ? 'لكل جلسة بومودورو' : 'Per focus session'}
              </span>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] mb-2">
                {isAr ? 'ساعات التركيز اليومية' : 'Focus Hours Chart'}
              </h3>
              <SimpleBarChart
                data={charts.focusBars}
                unit={isAr ? ' س' : 'h'}
                emptyText={isAr ? 'لا توجد جلسات تركيز' : 'No focus sessions'}
              />
            </Card>
            <Card>
              <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] mb-2">
                {isAr ? 'المهام المكتملة' : 'Completed Tasks Chart'}
              </h3>
              <SimpleBarChart
                data={charts.completedBars}
                colorClass="bg-gradient-to-t from-[#059669] to-[#10b981]"
                emptyText={isAr ? 'لا توجد مهام مكتملة' : 'No completed tasks'}
              />
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7">
              <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] mb-3">
                {isAr ? 'اتجاه النشاط والإنتاجية' : 'Productivity Trend'}
              </h3>
              <TrendLineChart
                data={charts.activityTrend}
                strokeColor="#ef4444"
                emptyText={isAr ? 'لا توجد بيانات كافية' : 'Not enough data'}
              />
            </Card>

            <Card className="lg:col-span-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5]">
                    {isAr ? 'المقارنة الشهرية' : 'Monthly Comparison'}
                  </h3>
                  <p className="text-xs text-[#6b7280] dark:text-[#737373] mt-0.5">
                    {isAr ? 'معدل الإنجاز' : 'Completion rate'}
                  </p>
                </div>
                <ProgressRing percentage={metrics.completionPct} size={68} strokeWidth={6} accent="crimson">
                  <span className="text-xs font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444]">
                    {metrics.completionPct}%
                  </span>
                </ProgressRing>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-[10px] bg-[#f3f4f6] dark:bg-[#1a1a1a] text-center">
                  <span className="block text-2xl font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444]">
                    {monthlyComparison.thisTasks} / {monthlyComparison.prevTasks}
                  </span>
                  <span className="text-xs text-[#6b7280] dark:text-[#737373]">
                    {isAr ? 'المهام (الحالي / الماضي)' : 'Tasks (This / Last)'}
                  </span>
                </div>
                <div className="p-4 rounded-[10px] bg-[#f3f4f6] dark:bg-[#1a1a1a] text-center">
                  <span className="block text-xl font-bold font-mono-tabular text-[#dc2626] dark:text-[#ef4444]">
                    {formatDuration(monthlyComparison.thisFocus, lang)}
                  </span>
                  <span className="text-xs text-[#6b7280] dark:text-[#737373]">
                    {isAr ? `الماضي: ${formatDuration(monthlyComparison.prevFocus, lang)}` : `Last: ${formatDuration(monthlyComparison.prevFocus, lang)}`}
                  </span>
                </div>
              </div>
            </Card>
          </div>

          <Card>
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5] mb-3">
              {isAr ? 'خريطة النشاط (آخر 30 يوماً)' : 'Activity Heatmap (Last 30 Days)'}
            </h3>
            <ActivityHeatmap
              cells={charts.heatmap30}
              emptyText={isAr ? 'لا يوجد نشاط مسجل' : 'No activity recorded'}
            />
          </Card>
        </>
      )}
    </div>
  );
}
