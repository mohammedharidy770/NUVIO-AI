import type { Habit, Language, SleepRecord, Task } from '../types/nuvio';

export function createId(prefix = 'nv'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return getTodayKey(dt);
}

export function getLastNDaysKeys(n: number, endDate = new Date()): string[] {
  const keys: string[] = [];
  const todayKey = getTodayKey(endDate);
  for (let i = n - 1; i >= 0; i--) {
    keys.push(addDays(todayKey, -i));
  }
  return keys;
}

export function formatReadableDate(dateStr: string, lang: Language): string {
  if (!dateStr) return '';
  const date = dateStr.length === 10 ? new Date(`${dateStr}T12:00:00`) : new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function formatFullDate(date: Date, lang: Language): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatDuration(minutes: number, lang: Language): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (lang === 'ar') {
    if (h === 0) return `${m} د`;
    if (m === 0) return `${h} س`;
    return `${h} س ${m} د`;
  }
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function calculateSleepDurationMinutes(bedtime: string, wakeTime: string): number {
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  if ([bh, bm, wh, wm].some((n) => Number.isNaN(n))) return 0;
  const bedMinutes = bh * 60 + bm;
  let wakeMinutes = wh * 60 + wm;
  if (wakeMinutes <= bedMinutes) {
    wakeMinutes += 24 * 60; // crosses midnight
  }
  return wakeMinutes - bedMinutes;
}

export function isTaskOverdue(task: Task, todayKey = getTodayKey()): boolean {
  if (task.status === 'completed') return false;
  if (!task.dueDate) return false;
  return task.dueDate < todayKey;
}

export function getEffectiveTaskStatus(task: Task, todayKey = getTodayKey()): Task['status'] {
  if (task.status === 'completed') return 'completed';
  if (isTaskOverdue(task, todayKey)) return 'overdue';
  return task.status === 'overdue' ? 'pending' : task.status;
}

export function calculateHabitStreaks(habit: Habit): {
  currentStreak: number;
  longestStreak: number;
  successRate: number;
} {
  const todayKey = getTodayKey();
  const createdKey = habit.createdAt ? habit.createdAt.slice(0, 10) : todayKey;
  const activeDays = habit.weekdays.length > 0 ? habit.weekdays : [0, 1, 2, 3, 4, 5, 6];

  let currentStreak = 0;
  let longestStreak = 0;
  let running = 0;

  // Evaluate last 90 days up to today
  const keys = getLastNDaysKeys(90);
  let scheduledCount = 0;
  let completedCount = 0;

  for (const key of keys) {
    if (key < createdKey) continue;
    const [y, m, d] = key.split('-').map(Number);
    const weekday = new Date(y, m - 1, d).getDay();
    if (!activeDays.includes(weekday)) continue;

    scheduledCount++;
    const progress = habit.logs[key] ?? 0;
    const done = progress >= habit.dailyTarget;

    if (done) {
      completedCount++;
      running++;
      if (running > longestStreak) longestStreak = running;
    } else if (key !== todayKey) {
      running = 0;
    }
  }

  // Current streak walking backward from today (allowing today to be in progress if yesterday was done)
  let walk = 0;
  for (let i = keys.length - 1; i >= 0; i--) {
    const key = keys[i];
    if (key < createdKey) break;
    const [y, m, d] = key.split('-').map(Number);
    const weekday = new Date(y, m - 1, d).getDay();
    if (!activeDays.includes(weekday)) continue;

    const done = (habit.logs[key] ?? 0) >= habit.dailyTarget;
    if (done) {
      walk++;
    } else if (key === todayKey) {
      continue;
    } else {
      break;
    }
  }
  currentStreak = walk;

  const successRate = scheduledCount > 0 ? Math.round((completedCount / scheduledCount) * 100) : 0;
  return { currentStreak, longestStreak, successRate };
}

export function getAverageSleepMinutes(records: SleepRecord[]): number {
  if (records.length === 0) return 0;
  const total = records.reduce((sum, r) => sum + r.durationMinutes, 0);
  return Math.round(total / records.length);
}
