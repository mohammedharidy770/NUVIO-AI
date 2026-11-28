import React, { useMemo, useState } from 'react';
import { Check, Edit3, Flame, Minus, Plus, Trash2, Trophy } from 'lucide-react';
import { WEEKDAYS_SHORT } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import type { Habit, HabitCategory } from '../../types/nuvio';
import { calculateHabitStreaks, getLastNDaysKeys, getTodayKey } from '../../utils/dates';
import { ProgressRing } from '../ui/MotionPrimitives';
import { Button, Card, ConfirmDialog, EmptyState, InputField, Modal, SelectField } from '../ui/Primitives';

const HABIT_BAR_TONES: Record<Habit['color'], string> = {
  blue: 'bg-[#3b82f6]',
  green: 'bg-[#10b981]',
  amber: 'bg-[#f59e0b]',
  red: 'bg-[#ef4444]',
  slate: 'bg-[#737373]',
};

const HABIT_RING_ACCENT: Record<Habit['color'], 'blue' | 'amber' | 'green' | 'crimson'> = {
  blue: 'blue',
  green: 'green',
  amber: 'amber',
  red: 'crimson',
  slate: 'crimson',
};

export function HabitsView() {
  const { state, createHabit, updateHabit, deleteHabit, setHabitProgress, pushToast } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const today = getTodayKey();
  const weekKeys = getLastNDaysKeys(7);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Habit | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<HabitCategory>('reading');
  const [color, setColor] = useState<Habit['color']>('red');
  const [dailyTarget, setDailyTarget] = useState(20);
  const [unit, setUnit] = useState(isAr ? 'صفحة' : 'pages');
  const [reminderTime, setReminderTime] = useState('');
  const [weekdays, setWeekdays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [error, setError] = useState('');

  const summary = useMemo(() => {
    const total = state.habits.length;
    let doneToday = 0;
    let topStreak = 0;
    for (const h of state.habits) {
      if ((h.logs[today] ?? 0) >= h.dailyTarget) doneToday++;
      const s = calculateHabitStreaks(h);
      if (s.currentStreak > topStreak) topStreak = s.currentStreak;
    }
    return { total, doneToday, topStreak };
  }, [state.habits, today]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setCategory('reading');
    setColor('red');
    setDailyTarget(1);
    setUnit(isAr ? 'مرة' : 'times');
    setReminderTime('');
    setWeekdays([0, 1, 2, 3, 4, 5, 6]);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (h: Habit) => {
    setEditing(h);
    setName(h.name);
    setDescription(h.description);
    setCategory(h.category);
    setColor(h.color);
    setDailyTarget(h.dailyTarget);
    setUnit(h.unit);
    setReminderTime(h.reminderTime);
    setWeekdays(h.weekdays);
    setError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(isAr ? 'يرجى إدخال اسم العادة.' : 'Habit name is required.');
      return;
    }
    if (dailyTarget < 1) {
      setError(isAr ? 'الهدف اليومي يجب أن يكون 1 على الأقل.' : 'Daily target must be at least 1.');
      return;
    }
    if (weekdays.length === 0) {
      setError(isAr ? 'اختر يوماً واحداً على الأقل في الأسبوع.' : 'Select at least one weekday.');
      return;
    }
    const payload = {
      name: name.trim(),
      description: description.trim(),
      icon: category,
      color,
      category,
      dailyTarget: Number(dailyTarget),
      unit: unit.trim() || (isAr ? 'مرة' : 'times'),
      reminderTime,
      weekdays,
    };

    if (editing) {
      updateHabit(editing.id, payload);
      pushToast(isAr ? 'تم تحديث العادة' : 'Habit updated', 'success');
    } else {
      createHabit(payload);
      pushToast(isAr ? 'تمت إضافة العادة' : 'Habit created', 'success');
    }
    setModalOpen(false);
  };

  const toggleWeekday = (dayIdx: number) => {
    setWeekdays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort()
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
          {isAr ? 'العادات اليومية' : 'Daily Habits'}
        </h2>
        <Button variant="primary" onClick={openNew}>
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'عادة جديدة' : 'New Habit'}</span>
        </Button>
      </div>

      {/* Habits Summary Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[10px] bg-[#ef4444]/10 text-[#dc2626] dark:text-[#ef4444] flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block">
              {isAr ? 'إجمالي العادات' : 'Total Habits'}
            </span>
            <span className="text-xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
              {summary.total}
            </span>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[10px] bg-[#10b981]/10 text-[#10b981] flex items-center justify-center shrink-0">
            <Check className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block">
              {isAr ? 'أُنجز اليوم' : 'Completed Today'}
            </span>
            <span className="text-xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
              {summary.doneToday}/{summary.total}
            </span>
          </div>
        </Card>

        <Card className="p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[10px] bg-[#f59e0b]/10 text-[#f59e0b] flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block">
              {isAr ? 'أطول سلسلة نشطة' : 'Top Active Streak'}
            </span>
            <span className="text-xl font-bold font-mono-tabular text-[#f59e0b]">
              {summary.topStreak} {isAr ? 'يوم' : 'd'}
            </span>
          </div>
        </Card>
      </div>

      {state.habits.length === 0 ? (
        <EmptyState
          icon={<Flame className="w-5 h-5" />}
          title={isAr ? 'لا توجد عادات بعد' : 'No habits yet'}
          action={
            <Button variant="primary" size="sm" onClick={openNew}>
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة عادة' : 'Add Habit'}</span>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {state.habits.map((habit) => {
            const todayVal = habit.logs[today] ?? 0;
            const pct = Math.min(100, Math.round((todayVal / Math.max(1, habit.dailyTarget)) * 100));
            const doneToday = todayVal >= habit.dailyTarget;
            const { currentStreak, longestStreak, successRate } = calculateHabitStreaks(habit);

            return (
              <Card key={habit.id} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProgressRing
                      percentage={pct}
                      size={48}
                      strokeWidth={4}
                      accent={doneToday ? 'green' : HABIT_RING_ACCENT[habit.color]}
                    >
                      <span className="text-[11px] font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                        {pct}%
                      </span>
                    </ProgressRing>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] truncate">
                        {habit.name}
                      </h3>
                      {habit.description && (
                        <p className="text-xs text-[#6b7280] dark:text-[#a3a3a3] truncate">{habit.description}</p>
                      )}
                      <div className="text-xs text-[#6b7280] dark:text-[#737373] mt-1 font-mono-tabular flex items-center gap-1.5">
                        <Flame className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                        <span>
                          {isAr ? 'السلسلة:' : 'Streak:'}{' '}
                          <span className="text-[#f59e0b] font-semibold">{currentStreak}</span> ·{' '}
                          {isAr ? 'الأطول:' : 'Best:'}{' '}
                          <span className="text-[#111827] dark:text-[#f5f5f5]">{longestStreak}</span> · {successRate}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(habit)}
                      className="p-1.5 rounded-lg text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5] cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(habit)}
                      className="p-1.5 rounded-lg text-[#6b7280] dark:text-[#737373] hover:text-[#ef4444] cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Controls */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tabular text-[#4b5563] dark:text-[#a3a3a3]">
                      {todayVal} / {habit.dailyTarget} {habit.unit}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHabitProgress(habit.id, today, Math.max(0, todayVal - 1))}
                        className="w-7 h-7 rounded-md border border-[#e5e7eb] dark:border-[#262626] bg-[#f9fafb] dark:bg-[#1a1a1a] flex items-center justify-center hover:border-[#dc2626]/40 dark:hover:border-[#ef4444]/40 cursor-pointer transition-colors"
                        aria-label="Decrease"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHabitProgress(habit.id, today, todayVal + 1)}
                        className="w-7 h-7 rounded-md border border-[#e5e7eb] dark:border-[#262626] bg-[#f9fafb] dark:bg-[#1a1a1a] flex items-center justify-center hover:border-[#dc2626]/40 dark:hover:border-[#ef4444]/40 cursor-pointer transition-colors"
                        aria-label="Increase"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHabitProgress(habit.id, today, doneToday ? 0 : habit.dailyTarget)}
                        className={`px-2.5 h-7 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-all ${
                          doneToday
                            ? 'bg-[#10b981]/15 text-[#10b981] border border-[#10b981]/30'
                            : 'bg-gradient-to-br from-[#dc2626] to-[#ef4444] text-white shadow-[0_2px_8px_rgba(220,38,38,0.25)] hover:opacity-95'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{doneToday ? (isAr ? 'مكتمل' : 'Done') : isAr ? 'إتمام' : 'Complete'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-[#f3f4f6] dark:bg-[#1a1a1a] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${doneToday ? 'bg-[#10b981]' : HABIT_BAR_TONES[habit.color]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* 7-Day Weekly Overview */}
                <div className="grid grid-cols-7 gap-1.5 pt-2.5 border-t border-[#e5e7eb] dark:border-[#262626]">
                  {weekKeys.map((k) => {
                    const [y, m, d] = k.split('-').map(Number);
                    const wd = new Date(y, m - 1, d).getDay();
                    const scheduled = habit.weekdays.includes(wd);
                    const val = habit.logs[k] ?? 0;
                    const done = val >= habit.dailyTarget;
                    return (
                      <button
                        key={k}
                        type="button"
                        disabled={!scheduled}
                        onClick={() => setHabitProgress(habit.id, k, done ? 0 : habit.dailyTarget)}
                        className={`py-1.5 rounded-lg text-center text-[11px] border transition-all cursor-pointer disabled:opacity-30 ${
                          done
                            ? 'bg-[#10b981]/15 border-[#10b981]/40 text-[#10b981] font-semibold'
                            : 'border-[#e5e7eb] dark:border-[#262626] bg-[#fafafa] dark:bg-[#1a1a1a] text-[#6b7280] dark:text-[#737373] hover:border-[#dc2626]/40 dark:hover:border-[#ef4444]/40'
                        }`}
                      >
                        <span className="block">{WEEKDAYS_SHORT[lang][wd]}</span>
                        <span className="font-mono-tabular text-[10px]">{done ? '✓' : val || '·'}</span>
                      </button>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? (isAr ? 'تعديل العادة' : 'Edit Habit') : isAr ? 'عادة جديدة' : 'New Habit'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-[#ef4444]/10 border border-[#ef4444]/25 text-xs text-[#dc2626] dark:text-[#ef4444]">
              {error}
            </div>
          )}
          <InputField
            label={isAr ? 'اسم العادة *' : 'Habit Name *'}
            placeholder={isAr ? 'مثال: قراءة يومية' : 'e.g., Daily Reading'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <InputField
            label={isAr ? 'الوصف' : 'Description'}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label={isAr ? 'النوع' : 'Category'}
              value={category}
              onChange={(e) => setCategory(e.target.value as HabitCategory)}
            >
              <option value="reading">{isAr ? 'قراءة' : 'Reading'}</option>
              <option value="studying">{isAr ? 'مذاكرة' : 'Studying'}</option>
              <option value="exercise">{isAr ? 'رياضة' : 'Exercise'}</option>
              <option value="writing">{isAr ? 'كتابة' : 'Writing'}</option>
              <option value="learning">{isAr ? 'تعلّم' : 'Learning'}</option>
              <option value="routine">{isAr ? 'روتين شخصي' : 'Personal Routine'}</option>
            </SelectField>
            <SelectField
              label={isAr ? 'اللون' : 'Color'}
              value={color}
              onChange={(e) => setColor(e.target.value as Habit['color'])}
            >
              <option value="red">{isAr ? 'أحمر قرمزي' : 'Crimson'}</option>
              <option value="green">{isAr ? 'أخضر' : 'Green'}</option>
              <option value="amber">{isAr ? 'كهرماني' : 'Amber'}</option>
              <option value="blue">{isAr ? 'أزرق' : 'Blue'}</option>
              <option value="slate">{isAr ? 'رمادي' : 'Neutral'}</option>
            </SelectField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <InputField
              type="number"
              min={1}
              label={isAr ? 'الهدف اليومي' : 'Daily Target'}
              value={dailyTarget}
              onChange={(e) => setDailyTarget(Number(e.target.value))}
            />
            <InputField
              label={isAr ? 'الوحدة' : 'Unit'}
              placeholder={isAr ? 'صفحة / دقيقة' : 'pages / min'}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
            <InputField
              type="time"
              label={isAr ? 'تذكير' : 'Reminder'}
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
            />
          </div>
          <div>
            <span className="block text-xs font-medium text-[#4b5563] dark:text-[#a3a3a3] mb-2">
              {isAr ? 'أيام التكرار' : 'Weekdays'}
            </span>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS_SHORT[lang].map((label, idx) => {
                const active = weekdays.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleWeekday(idx)}
                    className={`py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#dc2626] dark:bg-[#ef4444] text-white border-transparent shadow-[0_2px_8px_rgba(220,38,38,0.25)]'
                        : 'border-[#e5e7eb] dark:border-[#262626] bg-[#f9fafb] dark:bg-[#1a1a1a] text-[#6b7280] dark:text-[#737373]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e5e7eb] dark:border-[#262626]">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary">
              {editing ? (isAr ? 'حفظ' : 'Save') : isAr ? 'إنشاء' : 'Create'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={isAr ? 'حذف العادة' : 'Delete Habit'}
        message={isAr ? `هل تريد حذف عادة "${deleteTarget?.name}"؟` : `Delete "${deleteTarget?.name}"?`}
        confirmLabel={isAr ? 'حذف' : 'Delete'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteHabit(deleteTarget.id);
            pushToast(isAr ? 'تم حذف العادة' : 'Habit deleted', 'info');
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
