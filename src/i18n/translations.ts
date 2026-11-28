import type { Language } from '../types/nuvio';

export const MOTIVATIONAL_QUOTES: Record<Language, string[]> = {
  ar: [
    'التركيز العميق ساعة واحدة يعادل ساعات من التشتت.',
    'الاستمرارية الصغيرة يومياً تصنع فرقاً لا يُصدق خلال شهر.',
    'رتب أولوياتك قبل أن يرتبها لك الآخرون.',
    'ابدأ بالمهمة الأصعب بينما ذهنك في قمة صفائه.',
    'الراحة الواعية جزء من الإنتاجية، وليست نقيضها.',
  ],
  en: [
    'One hour of deep focus outweighs hours of scattered effort.',
    'Small daily consistency compounds into remarkable results.',
    'Prioritize your day before external demands do it for you.',
    'Start with your highest-leverage task while your mind is sharp.',
    'Intentional rest is part of productivity, not the opposite of it.',
  ],
};

export const WEEKDAYS_SHORT: Record<Language, string[]> = {
  ar: ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

export const PRIORITY_LABELS: Record<Language, Record<'low' | 'medium' | 'high' | 'urgent', string>> = {
  ar: {
    low: 'منخفضة',
    medium: 'متوسطة',
    high: 'عالية',
    urgent: 'عاجلة',
  },
  en: {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    urgent: 'Urgent',
  },
};

export const STATUS_LABELS: Record<Language, Record<'pending' | 'in_progress' | 'completed' | 'overdue', string>> = {
  ar: {
    pending: 'قيد الانتظار',
    in_progress: 'قيد التنفيذ',
    completed: 'مكتملة',
    overdue: 'متأخرة',
  },
  en: {
    pending: 'Pending',
    in_progress: 'In Progress',
    completed: 'Completed',
    overdue: 'Overdue',
  },
};

export const NAV_LABELS: Record<
  Language,
  {
    dashboard: string;
    tasks: string;
    focus: string;
    calendar: string;
    reports: string;
    habits: string;
    prayer: string;
    sleep: string;
    water: string;
    notes: string;
    ai: string;
    settings: string;
  }
> = {
  ar: {
    dashboard: 'لوحة التحكم',
    tasks: 'المهام',
    focus: 'التركيز',
    calendar: 'التقويم',
    reports: 'التقارير',
    habits: 'العادات',
    prayer: 'الصلاة',
    sleep: 'النوم',
    water: 'المياه',
    notes: 'الملاحظات',
    ai: 'AI Nuvio',
    settings: 'الإعدادات',
  },
  en: {
    dashboard: 'Dashboard',
    tasks: 'Tasks',
    focus: 'Focus',
    calendar: 'Calendar',
    reports: 'Reports',
    habits: 'Habits',
    prayer: 'Prayer Times',
    sleep: 'Sleep',
    water: 'Water',
    notes: 'Notes',
    ai: 'AI Nuvio',
    settings: 'Settings',
  },
};

export function getGreeting(lang: Language, name: string): string {
  const hour = new Date().getHours();
  if (lang === 'ar') {
    const salutation =
      hour < 12 ? 'صباح الخير' : hour < 17 ? 'طاب يومك' : 'مساء الخير';
    return name ? `${salutation}، ${name}` : salutation;
  }
  const salutation =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return name ? `${salutation}, ${name}` : salutation;
}
