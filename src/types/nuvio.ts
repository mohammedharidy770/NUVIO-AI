export type AppSection =
  | 'dashboard'
  | 'tasks'
  | 'focus'
  | 'calendar'
  | 'reports'
  | 'habits'
  | 'prayer'
  | 'sleep'
  | 'water'
  | 'notes'
  | 'ai'
  | 'settings';

export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'overdue';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export interface TaskHistoryEntry {
  id: string;
  timestamp: string;
  action: string;
  details?: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  startDate: string; // YYYY-MM-DD or ''
  dueDate: string; // YYYY-MM-DD or ''
  startTime: string; // HH:mm or ''
  estimatedDuration: number; // minutes
  actualDuration: number; // minutes
  recurrence: TaskRecurrence;
  reminder: boolean;
  reminderTime: string; // HH:mm or ''
  autoStartFocus?: boolean;
  tags: string[];
  completedAt: string | null;
  history: TaskHistoryEntry[];
}

export type FocusMode = 'pomodoro' | 'short_break' | 'long_break';

export interface FocusSession {
  id: string;
  mode: FocusMode;
  durationMinutes: number;
  startedAt: string;
  completedAt: string;
  taskId: string | null;
  taskTitle: string | null;
}

export interface FocusTimerState {
  mode: FocusMode;
  isRunning: boolean;
  startedAt: number | null; // epoch ms when current running interval started
  pausedRemainingMs: number;
  durationMs: number;
  linkedTaskId: string | null;
  lastCompletedEndTs: number | null;
}

export type HabitCategory = 'reading' | 'studying' | 'exercise' | 'writing' | 'learning' | 'routine';

export interface Habit {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: 'blue' | 'green' | 'amber' | 'red' | 'slate';
  category: HabitCategory;
  dailyTarget: number;
  unit: string;
  reminderTime: string;
  weekdays: number[]; // 0 (Sun) - 6 (Sat)
  createdAt: string;
  updatedAt: string;
  logs: Record<string, number>; // YYYY-MM-DD -> progress amount
}

export type PrayerMethodId =
  | 'Egyptian'
  | 'UmmAlQura'
  | 'MuslimWorldLeague'
  | 'NorthAmerica'
  | 'Karachi'
  | 'Dubai'
  | 'Qatar'
  | 'Kuwait';

export interface PrayerConfig {
  cityId: string;
  cityNameAr: string;
  cityNameEn: string;
  latitude: number;
  longitude: number;
  timezone: string;
  method: PrayerMethodId;
  madhab: 'Shafi' | 'Hanafi';
  useGeolocation: boolean;
}

export type SleepQuality = 'poor' | 'fair' | 'good' | 'excellent';

export interface SleepRecord {
  id: string;
  date: string; // YYYY-MM-DD (wake-up / record date)
  bedtime: string; // HH:mm
  wakeTime: string; // HH:mm
  durationMinutes: number;
  quality: SleepQuality;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type WaterUnit = 'ml' | 'L' | 'cups';

export interface WaterLog {
  id: string;
  date: string; // YYYY-MM-DD
  amountMl: number;
  timestamp: string;
}

export interface WaterState {
  dailyTargetMl: number;
  unit: WaterUnit;
  hourlyReminder: boolean;
  logs: WaterLog[];
}

export type NoteColor = 'default' | 'blue' | 'green' | 'amber' | 'red';

export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  color: NoteColor;
  createdAt: string;
  updatedAt: string;
}

export type AiSkillId = 'planning' | 'study' | 'writing' | 'expert';

export interface AiExecutedAction {
  actionId: string;
  toolName: string;
  summary: string;
  status: 'executed' | 'pending_confirmation' | 'cancelled' | 'error';
  args: Record<string, unknown>;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  actions?: AiExecutedAction[];
  error?: boolean;
}

export interface AiConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AiMessage[];
}

export interface AiConfigState {
  activeSkill: AiSkillId;
  memoryEnabled: boolean;
  memorySummary: string;
  activeConversationId: string;
  conversations: AiConversation[];
}

export interface NuvioSettings {
  theme: ThemeMode;
  language: Language;
  userName: string;
  userAvatar?: string;
  sidebarCollapsed?: boolean;
  focusDurations: {
    pomodoro: number;
    short_break: number;
    long_break: number;
  };
  notifications: {
    timer: boolean;
    tasks: boolean;
    habits: boolean;
    water: boolean;
    prayer?: boolean;
    sound?: boolean;
  };
}

export interface TaskCompletionLog {
  id: string;
  taskId: string;
  title: string;
  date: string; // YYYY-MM-DD
  completedAt: string;
  category: string;
  priority: TaskPriority;
}

export interface NuvioWorkspaceState {
  version: number;
  updatedAt: string;
  tasks: Task[];
  taskCompletions: TaskCompletionLog[];
  focusTimer: FocusTimerState;
  focusSessions: FocusSession[];
  habits: Habit[];
  prayer: PrayerConfig;
  sleepRecords: SleepRecord[];
  water: WaterState;
  notes: Note[];
  ai: AiConfigState;
  settings: NuvioSettings;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}
