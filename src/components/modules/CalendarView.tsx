import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Bell, Calendar as CalendarIcon, CheckCircle2, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { WEEKDAYS_SHORT } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import type { Task } from '../../types/nuvio';
import { addDays, formatDuration, getTodayKey } from '../../utils/dates';
import { NUVIO_EASE } from '../ui/MotionPrimitives';
import { Button, Card, EmptyState, SelectField } from '../ui/Primitives';
import { TaskEditorModal } from './TaskEditorModal';

type CalendarMode = 'monthly' | 'weekly' | 'daily';
type CalendarFilter = 'all' | 'active' | 'completed' | 'reminders';

export function CalendarView() {
  const { state, toggleCompleteTask } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const todayKey = getTodayKey();

  const [mode, setMode] = useState<CalendarMode>('monthly');
  const [filter, setFilter] = useState<CalendarFilter>('all');
  const [anchorDate, setAnchorDate] = useState<string>(todayKey);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedNewDate, setSelectedNewDate] = useState<string>(todayKey);

  const filteredTasks = useMemo(() => {
    return state.tasks.filter((t) => {
      if (filter === 'active') return t.status !== 'completed';
      if (filter === 'completed') return t.status === 'completed';
      if (filter === 'reminders') return Boolean(t.reminder);
      return true;
    });
  }, [state.tasks, filter]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of filteredTasks) {
      const key = t.dueDate || t.startDate;
      if (!key) continue;
      const arr = map.get(key) || [];
      arr.push(t);
      map.set(key, arr);
    }
    return map;
  }, [filteredTasks]);

  const anchorObj = useMemo(() => {
    const [y, m, d] = anchorDate.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [anchorDate]);

  const navigate = (dir: -1 | 1) => {
    if (mode === 'daily') {
      setAnchorDate(addDays(anchorDate, dir));
    } else if (mode === 'weekly') {
      setAnchorDate(addDays(anchorDate, dir * 7));
    } else {
      const next = new Date(anchorObj.getFullYear(), anchorObj.getMonth() + dir, 1);
      setAnchorDate(getTodayKey(next));
    }
  };

  const monthGrid = useMemo(() => {
    const year = anchorObj.getFullYear();
    const month = anchorObj.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dateKey: string; dayNum: number; inMonth: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      const dt = new Date(year, month, -i);
      cells.push({ dateKey: getTodayKey(dt), dayNum: dt.getDate(), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      cells.push({ dateKey: getTodayKey(dt), dayNum: d, inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const dt = new Date(year, month, daysInMonth + (cells.length - startOffset - daysInMonth) + 1);
      cells.push({ dateKey: getTodayKey(dt), dayNum: dt.getDate(), inMonth: false });
    }
    return cells;
  }, [anchorObj]);

  const weekDates = useMemo(() => {
    const startOfWeek = addDays(anchorDate, -anchorObj.getDay());
    return Array.from({ length: 7 }, (_, i) => addDays(startOfWeek, i));
  }, [anchorDate, anchorObj]);

  const headerTitle = useMemo(() => {
    if (mode === 'daily') {
      return new Intl.DateTimeFormat(isAr ? 'ar-u-nu-latn' : 'en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }).format(anchorObj);
    }
    return new Intl.DateTimeFormat(isAr ? 'ar-u-nu-latn' : 'en-US', {
      month: 'long',
      year: 'numeric',
    }).format(anchorObj);
  }, [anchorObj, mode, isAr]);

  const openCreateOnDate = (dateKey: string) => {
    setEditingTask(null);
    setSelectedNewDate(dateKey);
    setEditorOpen(true);
  };

  const openEditTask = (task: Task) => {
    setEditingTask(task);
    setEditorOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => navigate(isAr ? 1 : -1)} aria-label="Previous">
            {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setAnchorDate(todayKey)}>
            {isAr ? 'اليوم' : 'Today'}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => navigate(isAr ? -1 : 1)} aria-label="Next">
            {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </Button>
          <h2 className="text-base sm:text-xl font-bold text-[#111827] dark:text-[#f5f5f5] ms-2">
            {headerTitle}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-[12px] bg-[#f9fafb] dark:bg-[#111111] border border-[#e5e7eb] dark:border-[#262626]">
            {(['daily', 'weekly', 'monthly'] as CalendarMode[]).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`relative px-3 py-1 rounded-[9px] text-xs font-semibold cursor-pointer transition-colors ${
                    active ? 'text-white' : 'text-[#4b5563] dark:text-[#a3a3a3]'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="nuvioCalendarMode"
                      transition={{ duration: 0.2, ease: NUVIO_EASE }}
                      className="absolute inset-0 rounded-[9px] bg-gradient-to-br from-[#ef4444] to-[#dc2626] pointer-events-none"
                    />
                  )}
                  <span className="relative z-10">
                    {m === 'daily'
                      ? isAr ? 'يومي' : 'Daily'
                      : m === 'weekly'
                        ? isAr ? 'أسبوعي' : 'Weekly'
                        : isAr ? 'شهري' : 'Monthly'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="w-36">
            <SelectField value={filter} onChange={(e) => setFilter(e.target.value as CalendarFilter)}>
              <option value="all">{isAr ? 'كل العناصر' : 'All items'}</option>
              <option value="active">{isAr ? 'المهام النشطة' : 'Active'}</option>
              <option value="completed">{isAr ? 'المكتملة' : 'Completed'}</option>
              <option value="reminders">{isAr ? 'التذكيرات' : 'Reminders'}</option>
            </SelectField>
          </div>

          <Button variant="primary" size="sm" onClick={() => openCreateOnDate(anchorDate)}>
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'جدولة مهمة' : 'Schedule'}</span>
          </Button>
        </div>
      </div>

      {/* Monthly View */}
      {mode === 'monthly' && (
        <Card className="p-0 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[#e5e7eb] dark:border-[#262626] bg-[#fafafa] dark:bg-[#1a1a1a]">
            {WEEKDAYS_SHORT[lang].map((dayName) => (
              <div
                key={dayName}
                className="py-2.5 text-center text-xs font-semibold text-[#6b7280] dark:text-[#737373]"
              >
                {dayName}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[#e5e7eb] dark:divide-[#262626]">
            {monthGrid.map((cell) => {
              const items = tasksByDate.get(cell.dateKey) || [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === anchorDate && !isToday;
              return (
                <div
                  key={cell.dateKey}
                  className={`min-h-[96px] sm:min-h-[112px] p-1.5 sm:p-2 flex flex-col gap-1 transition-colors ${
                    !cell.inMonth ? 'opacity-40 bg-[#f9fafb] dark:bg-[#0a0a0a]' : ''
                  } ${
                    isToday
                      ? 'bg-[#dc2626]/[0.07]'
                      : isSelected
                        ? 'ring-1 ring-inset ring-[#ef4444]/60'
                        : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorDate(cell.dateKey);
                        setMode('daily');
                      }}
                      className={`w-7 h-7 rounded-[8px] text-xs font-mono-tabular flex items-center justify-center cursor-pointer transition-all ${
                        isToday
                          ? 'bg-[#dc2626] dark:bg-[#ef4444] text-white font-bold shadow-[0_4px_12px_rgba(220,38,38,0.3)]'
                          : 'text-[#111827] dark:text-[#f5f5f5] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f]'
                      }`}
                    >
                      {cell.dayNum}
                    </button>
                    <button
                      type="button"
                      onClick={() => openCreateOnDate(cell.dateKey)}
                      aria-label={`Add task on ${cell.dateKey}`}
                      className="text-[#6b7280] dark:text-[#737373] hover:text-[#dc2626] dark:hover:text-[#ef4444] p-0.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-1 overflow-y-auto">
                    {items.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openEditTask(t)}
                        className={`w-full text-start px-1.5 py-0.5 rounded-[6px] text-[11px] truncate block cursor-pointer transition-colors ${
                          t.status === 'completed'
                            ? 'bg-[#10b981]/12 text-[#10b981] line-through'
                            : 'bg-[#dc2626]/12 text-[#dc2626] dark:text-[#ef4444] hover:bg-[#dc2626]/20'
                        }`}
                      >
                        {t.startTime ? `${t.startTime} ` : ''}
                        {t.title}
                      </button>
                    ))}
                    {items.length > 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(cell.dateKey);
                          setMode('daily');
                        }}
                        className="text-[10px] text-[#6b7280] dark:text-[#737373] hover:text-[#dc2626] dark:hover:text-[#ef4444] px-1 cursor-pointer"
                      >
                        +{items.length - 3} {isAr ? 'أخرى' : 'more'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Weekly View */}
      {mode === 'weekly' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDates.map((dateKey) => {
            const [y, m, d] = dateKey.split('-').map(Number);
            const dt = new Date(y, m - 1, d);
            const isToday = dateKey === todayKey;
            const items = tasksByDate.get(dateKey) || [];
            return (
              <Card
                key={dateKey}
                className={`p-3 flex flex-col gap-2 ${
                  isToday ? 'border-[#dc2626] dark:border-[#ef4444] shadow-[0_0_20px_rgba(220,38,38,0.14)]' : ''
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#e5e7eb] dark:border-[#262626] pb-2">
                  <div>
                    <span className="text-[11px] text-[#6b7280] dark:text-[#737373] block">
                      {WEEKDAYS_SHORT[lang][dt.getDay()]}
                    </span>
                    <span
                      className={`text-sm font-bold font-mono-tabular ${
                        isToday ? 'text-[#dc2626] dark:text-[#ef4444]' : ''
                      }`}
                    >
                      {d}/{m}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateOnDate(dateKey)}
                    className="p-1 text-[#6b7280] dark:text-[#737373] hover:text-[#dc2626] dark:hover:text-[#ef4444] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-1.5 flex-1">
                  {items.length === 0 ? (
                    <p className="text-[11px] text-[#6b7280] dark:text-[#737373] py-3 text-center">—</p>
                  ) : (
                    items.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openEditTask(t)}
                        className={`w-full text-start p-2 rounded-[10px] border text-xs cursor-pointer transition-colors ${
                          t.status === 'completed'
                            ? 'border-[#10b981]/30 bg-[#10b981]/8 text-[#6b7280] dark:text-[#737373] line-through'
                            : 'border-[#e5e7eb] dark:border-[#262626] bg-[#fafafa] dark:bg-[#1a1a1a] hover:border-[#dc2626]/50 dark:hover:border-[#ef4444]/50'
                        }`}
                      >
                        <div className="font-semibold truncate">{t.title}</div>
                        <div className="text-[10px] text-[#6b7280] dark:text-[#737373] font-mono-tabular mt-0.5">
                          {t.startTime || '—'} · {formatDuration(t.estimatedDuration, lang)}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Daily View */}
      {mode === 'daily' && (
        <Card>
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#e5e7eb] dark:border-[#262626]">
            <h3 className="text-base font-semibold text-[#111827] dark:text-[#f5f5f5]">
              {isAr ? 'جدول اليوم' : 'Day Schedule'} · <span className="font-mono-tabular">{anchorDate}</span>
            </h3>
            <Button variant="secondary" size="sm" onClick={() => openCreateOnDate(anchorDate)}>
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة لهذا اليوم' : 'Add to this day'}</span>
            </Button>
          </div>
          {(tasksByDate.get(anchorDate) || []).length === 0 ? (
            <EmptyState
              icon={<CalendarIcon className="w-5 h-5" />}
              title={isAr ? 'لا توجد مهام مجدولة لهذا اليوم' : 'No tasks scheduled for this date'}
              action={
                <Button variant="primary" size="sm" onClick={() => openCreateOnDate(anchorDate)}>
                  {isAr ? 'إضافة مهمة' : 'Add Task'}
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[#e5e7eb] dark:divide-[#262626]">
              {(tasksByDate.get(anchorDate) || []).map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleCompleteTask(t.id)}
                      className="text-[#6b7280] hover:text-[#10b981] cursor-pointer shrink-0"
                    >
                      <CheckCircle2 className={`w-5 h-5 ${t.status === 'completed' ? 'text-[#10b981]' : ''}`} />
                    </button>
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => openEditTask(t)}
                        className={`text-sm font-semibold text-start truncate block cursor-pointer ${
                          t.status === 'completed'
                            ? 'line-through text-[#6b7280] dark:text-[#737373]'
                            : 'text-[#111827] dark:text-[#f5f5f5]'
                        }`}
                      >
                        {t.title}
                      </button>
                      <div className="flex items-center gap-2 text-xs text-[#6b7280] dark:text-[#737373] font-mono-tabular">
                        <span>{t.startTime || (isAr ? 'طوال اليوم' : 'All day')}</span>
                        <span>·</span>
                        <span>{formatDuration(t.estimatedDuration, lang)}</span>
                        {t.reminder && (
                          <>
                            <span>·</span>
                            <Bell className="w-3 h-3 text-[#f59e0b] inline" />
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => openEditTask(t)}>
                    {isAr ? 'تعديل' : 'Edit'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <TaskEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        editingTask={editingTask}
        defaultDate={selectedNewDate}
      />
    </div>
  );
}
