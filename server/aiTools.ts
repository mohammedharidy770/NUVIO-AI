import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { Content, FunctionDeclaration, Part } from '@google/genai';
import type { AiSkillId, NuvioWorkspaceState } from '../src/types/nuvio.ts';
import { applyToolActionToState } from '../src/store/actionExecutor.ts';
import { getTodayKey, getLastNDaysKeys, isTaskOverdue } from '../src/utils/dates.ts';


function parseScheduleClock(value: string, inheritedMarker = ''): number | null {
  const match = value.match(/(\d{1,2}):(\d{2})\s*(صباحًا|صباحا|مساءً|مساء|ص|م|ظ)?/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  const marker = (match[3] || inheritedMarker).toLowerCase();
  if (marker.startsWith('ص')) hour = hour % 12;
  else if (marker.startsWith('م')) hour = (hour % 12) + 12;
  else if (marker === 'ظ') hour = hour === 12 ? 12 : hour + 12;
  return hour * 60 + minute;
}

function parseScheduleDuration(value: string): number {
  const minutes = value.match(/(\d{1,3})\s*دقيق/);
  if (minutes) return Number(minutes[1]);
  if (/ساعة\s*(?:ونصف|ونص)|ساعة\s*و\s*نصف/.test(value)) return 90;
  if (/ساعتين|ساعتان/.test(value)) return 120;
  if (/نصف\s*ساعة/.test(value)) return 30;
  if (/ساعة/.test(value)) return 60;
  return 30;
}

function isScheduleTimeCell(value: string): boolean {
  return /\d{1,2}:\d{2}\s*(?:ص|م|ظ)?\s*[–—-]\s*\d{1,2}:\d{2}/i.test(value)
    || /(?:بعد الصلاة|بعدها|بعد (?:الفجر|الظهر|العصر|المغرب|العشاء)|حتى\s+\d{1,2}:\d{2}|عند أذان|بعد أذان|قبل أذان|من أذان)/i.test(value);
}

function parseScheduleRows(message: string): Array<Record<string, unknown>> {
  const lines = message.replace(/&nbsp;|&#x20;/gi, ' ').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const pairs: Array<{ time: string; title: string }> = [];
  let pendingTime = '';

  const clean = (value: string) => value.replace(/^\s*[-*+]\s*/, '').replace(/\*\*/g, '').replace(/\x60/g, '').replace(/<[^>]*>/g, '').trim();
  const isHeaderOrDivider = (value: string) => !value || /^[-:\s]+$/.test(value) || /^(الوقت|المهمة|time|task|التوقيت|النشاط)$/i.test(value);

  for (const rawLine of lines) {
    const cells = rawLine.includes('|')
      ? rawLine.split('|').map(clean).filter((cell) => !isHeaderOrDivider(cell))
      : [clean(rawLine)].filter((cell) => !isHeaderOrDivider(cell));
    if (cells.length === 0) continue;

    const timeIndex = cells.findIndex(isScheduleTimeCell);
    if (timeIndex >= 0) {
      const time = cells[timeIndex];
      const title = cells.find((cell, index) => index !== timeIndex && !isScheduleTimeCell(cell));
      if (title) {
        pairs.push({ time, title });
        pendingTime = '';
      } else pendingTime = time;
      continue;
    }

    if (pendingTime) {
      const title = cells.find((cell) => !isScheduleTimeCell(cell));
      if (title && !/^(جدول اليوم|جدول|الجدول)$/i.test(title)) {
        pairs.push({ time: pendingTime, title });
        pendingTime = '';
      }
      continue;
    }

    const combined = rawLine.match(/((?:\d{1,2}:\d{2}.*?(?:[–—-].*?\d{1,2}:\d{2}\s*(?:ص|م|ظ)?))|(?:بعد الصلاة|بعدها|حتى\s+\d{1,2}:\d{2}|عند أذان[^|]*?))\s*[|–—-]?\s+(.+)$/i);
    if (combined) {
      const title = clean(combined[2]);
      if (title && !isHeaderOrDivider(title)) pairs.push({ time: clean(combined[1]), title });
    }
  }

  const seen = new Set<string>();
  return pairs.slice(0, 50).filter(({ time, title }) => {
    const key = time.replace(/\s+/g, ' ').toLowerCase() + '|' + title.replace(/\s+/g, ' ').toLowerCase();
    if (!title.trim() || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(({ time, title }) => {
    const range = time.match(/(\d{1,2}:\d{2})\s*(صباحًا|صباحا|مساءً|مساء|ص|م|ظ)?\s*[–—-]\s*(\d{1,2}:\d{2})\s*(صباحًا|صباحا|مساءً|مساء|ص|م|ظ)?/i);
    let startTime = '';
    let duration = parseScheduleDuration(title + ' ' + time);
    if (range) {
      const startMarker = range[2] || range[4] || '';
      const endMarker = range[4] || range[2] || '';
      const startMinutes = parseScheduleClock(range[1] + ' ' + startMarker);
      let endMinutes = parseScheduleClock(range[3] + ' ' + endMarker);
      if (startMinutes !== null && endMinutes !== null) {
        if (endMinutes <= startMinutes) endMinutes += 24 * 60;
        duration = Math.max(1, endMinutes - startMinutes);
        startTime = String(Math.floor(startMinutes / 60)).padStart(2, '0') + ':' + String(startMinutes % 60).padStart(2, '0');
      }
    }
    const isStudy = /حديث|توحيد|كيمياء|فيزياء|نحو|أحياء|احياء|استاتيكا|مذاكرة|مراجعة|درس|فقه|تفسير|بلاغة|صرف|أدب/i.test(title);
    const isRest = /راحة|نوم|استحمام|إفطار|فطار|وقت مفتوح/i.test(title);
    const isPrayer = /صلاة|أذان|الفجر|الظهر|العصر|المغرب|العشاء/i.test(title);
    return {
      title,
      description: 'موعد الجدول: ' + time,
      category: isStudy ? 'دراسة' : isPrayer ? 'عبادة' : isRest ? 'راحة' : 'شخصي',
      startTime,
      estimatedDuration: duration,
      priority: isStudy ? 'high' : 'medium',
      recurrence: 'none',
    };
  });
}

let cachedAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

const DESTRUCTIVE_TOOLS = new Set(['deleteTask', 'deleteHabit', 'deleteNote']);

export const NUVIO_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  // Tasks
  {
    name: 'createTasksBatch',
    description: 'Create EVERY item from a user-provided timetable, daily schedule, agenda, or task list in one operation. IMPORTANT: include ALL rows exactly as separate tasks, including study, work, exercise, meals, shopping, transport, breaks, rest, sleep, prayers, appointments, and free time. Never filter by category or omit non-study activities. Use this tool instead of calling createTask repeatedly. Maximum 50 items.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tasks: {
          type: Type.ARRAY,
          description: 'All schedule rows, in the same order as provided. One object per row.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Readable task title. Preserve activity and emoji if supplied.' },
              description: { type: Type.STRING, description: 'Extra details, timing notes, or relative-time instructions from the row.' },
              category: { type: Type.STRING, description: 'Study, work, personal, health, prayer, rest, or other suitable category.' },
              startDate: { type: Type.STRING, description: 'YYYY-MM-DD or today/tomorrow when known.' },
              dueDate: { type: Type.STRING, description: 'YYYY-MM-DD or today/tomorrow when known.' },
              startTime: { type: Type.STRING, description: 'HH:mm 24-hour time when explicit; leave empty for relative times.' },
              estimatedDuration: { type: Type.NUMBER, description: 'Duration in minutes when known.' },
              priority: { type: Type.STRING, description: 'low, medium, high, urgent.' },
              recurrence: { type: Type.STRING, description: 'none, daily, weekly, monthly.' },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['title'],
          },
        },
      },
      required: ['tasks'],
    },
  },
  {
    name: 'createTask',
    description: 'Create a new task in Nuvio.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Task title.' },
        description: { type: Type.STRING, description: 'Task details or notes.' },
        category: { type: Type.STRING, description: 'Category name, e.g. دراسة, عمل, شخصي.' },
        priority: { type: Type.STRING, description: 'One of: low, medium, high, urgent.' },
        dueDate: { type: Type.STRING, description: 'YYYY-MM-DD, or "today", or "tomorrow".' },
        startDate: { type: Type.STRING, description: 'YYYY-MM-DD, or "today", or "tomorrow".' },
        startTime: { type: Type.STRING, description: 'Start time in HH:mm 24h format.' },
        estimatedDuration: { type: Type.NUMBER, description: 'Estimated duration in minutes.' },
        recurrence: { type: Type.STRING, description: 'One of: none, daily, weekly, monthly.' },
        tags: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['title'],
    },
  },
  {
    name: 'updateTask',
    description: 'Update an existing task by ID or title query.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING },
        titleQuery: { type: Type.STRING, description: 'Partial title to locate the task.' },
        newTitle: { type: Type.STRING },
        description: { type: Type.STRING },
        priority: { type: Type.STRING, description: 'low, medium, high, urgent' },
        status: { type: Type.STRING, description: 'pending, in_progress, completed' },
        dueDate: { type: Type.STRING },
        estimatedDuration: { type: Type.NUMBER },
      },
    },
  },
  {
    name: 'completeTask',
    description: 'Mark a task as completed by ID or title query.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING },
        titleQuery: { type: Type.STRING, description: 'Title or keywords of the task to complete.' },
      },
    },
  },
  {
    name: 'deleteTask',
    description: 'Delete a task permanently (requires user confirmation).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING },
        titleQuery: { type: Type.STRING },
      },
    },
  },
  {
    name: 'listTasks',
    description: 'List tasks filtered by status or timeframe.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        filter: { type: Type.STRING, description: 'all, today, pending, in_progress, completed, overdue' },
      },
    },
  },
  {
    name: 'searchTasks',
    description: 'Search tasks by keyword in title, description, or category.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
      },
      required: ['query'],
    },
  },
  // Focus
  {
    name: 'startFocus',
    description: 'Start a focus or break timer session.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mode: { type: Type.STRING, description: 'pomodoro, short_break, or long_break' },
        durationMinutes: { type: Type.NUMBER, description: 'Duration in minutes (e.g. 25, 45, 50).' },
        taskTitle: { type: Type.STRING, description: 'Optional task title to link to the session.' },
      },
    },
  },
  {
    name: 'pauseFocus',
    description: 'Pause the active focus timer.',
    parameters: { type: Type.OBJECT, properties: { reason: { type: Type.STRING } } },
  },
  {
    name: 'resumeFocus',
    description: 'Resume a paused focus timer.',
    parameters: { type: Type.OBJECT, properties: { confirm: { type: Type.BOOLEAN } } },
  },
  {
    name: 'resetFocus',
    description: 'Reset the focus timer back to its default duration.',
    parameters: { type: Type.OBJECT, properties: { confirm: { type: Type.BOOLEAN } } },
  },
  {
    name: 'getFocusStats',
    description: 'Get focus session statistics (total minutes, completed sessions).',
    parameters: { type: Type.OBJECT, properties: { period: { type: Type.STRING, description: 'today, week, all' } } },
  },
  // Habits
  {
    name: 'createHabit',
    description: 'Create a new daily or weekly habit.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Habit name, e.g. قراءة يومية' },
        description: { type: Type.STRING },
        category: { type: Type.STRING, description: 'reading, studying, exercise, writing, learning, routine' },
        dailyTarget: { type: Type.NUMBER, description: 'Daily target count, default 1.' },
        unit: { type: Type.STRING, description: 'Unit label e.g. صفحة, دقيقة, مرة.' },
      },
      required: ['name'],
    },
  },
  {
    name: 'updateHabit',
    description: 'Update an existing habit.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING },
        nameQuery: { type: Type.STRING },
        newName: { type: Type.STRING },
        dailyTarget: { type: Type.NUMBER },
        unit: { type: Type.STRING },
      },
    },
  },
  {
    name: 'completeHabit',
    description: 'Record progress or completion for a habit today.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING },
        nameQuery: { type: Type.STRING },
        amount: { type: Type.NUMBER },
        date: { type: Type.STRING },
      },
    },
  },
  {
    name: 'deleteHabit',
    description: 'Delete a habit permanently (requires user confirmation).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        habitId: { type: Type.STRING },
        nameQuery: { type: Type.STRING },
      },
    },
  },
  {
    name: 'getHabitStats',
    description: 'Get all habits and today progress.',
    parameters: { type: Type.OBJECT, properties: { includeAll: { type: Type.BOOLEAN } } },
  },
  // Calendar
  {
    name: 'createCalendarEvent',
    description: 'Add the requested task or activity to the Nuvio calendar/schedule. Use this when the user says put it in the schedule, add it to the calendar, schedule it, or uses a follow-up such as خده في الجدول / حطه في التقويم. Resolve pronouns and the task title from recent conversation history. If no date is stated, use today; if no time is stated, leave startTime empty. Do not merely acknowledge: call this tool.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        date: { type: Type.STRING, description: 'YYYY-MM-DD, today, or tomorrow' },
        startTime: { type: Type.STRING, description: 'HH:mm' },
        estimatedDuration: { type: Type.NUMBER },
      },
      required: ['title', 'date'],
    },
  },
  {
    name: 'listCalendarEvents',
    description: 'List scheduled calendar tasks for a date or upcoming days.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        date: { type: Type.STRING, description: 'YYYY-MM-DD or today' },
      },
    },
  },
  // Notes
  {
    name: 'createNote',
    description: 'Create a personal note.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        content: { type: Type.STRING },
        tags: { type: Type.ARRAY, items: { type: Type.STRING } },
        color: { type: Type.STRING, description: 'default, blue, green, amber, red' },
      },
      required: ['title'],
    },
  },
  {
    name: 'updateNote',
    description: 'Update an existing note.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteId: { type: Type.STRING },
        titleQuery: { type: Type.STRING },
        newTitle: { type: Type.STRING },
        content: { type: Type.STRING },
      },
    },
  },
  {
    name: 'deleteNote',
    description: 'Delete a note permanently (requires user confirmation).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteId: { type: Type.STRING },
        titleQuery: { type: Type.STRING },
      },
    },
  },
  {
    name: 'searchNotes',
    description: 'Search personal notes by query.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING },
      },
      required: ['query'],
    },
  },
  // Water
  {
    name: 'addWater',
    description: 'Record water intake in milliliters or cups (1 cup = 250 ml).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        amountMl: { type: Type.NUMBER, description: 'Water amount in ml.' },
        cups: { type: Type.NUMBER, description: 'Number of cups (250ml each).' },
      },
    },
  },
  {
    name: 'getWaterStats',
    description: 'Get today water intake vs daily target.',
    parameters: { type: Type.OBJECT, properties: { date: { type: Type.STRING } } },
  },
  // Sleep
  {
    name: 'createSleepRecord',
    description: 'Log a sleep session with bedtime and wakeTime.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        date: { type: Type.STRING, description: 'YYYY-MM-DD' },
        bedtime: { type: Type.STRING, description: 'HH:mm' },
        wakeTime: { type: Type.STRING, description: 'HH:mm' },
        quality: { type: Type.STRING, description: 'poor, fair, good, excellent' },
        notes: { type: Type.STRING },
      },
      required: ['bedtime', 'wakeTime'],
    },
  },
  {
    name: 'updateSleepRecord',
    description: 'Update a sleep record by ID or date.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        recordId: { type: Type.STRING },
        date: { type: Type.STRING },
        bedtime: { type: Type.STRING },
        wakeTime: { type: Type.STRING },
        quality: { type: Type.STRING },
        notes: { type: Type.STRING },
      },
    },
  },
  {
    name: 'getSleepStats',
    description: 'Get sleep records and average sleep duration.',
    parameters: { type: Type.OBJECT, properties: { days: { type: Type.NUMBER } } },
  },
  // Reports
  {
    name: 'getDailyReport',
    description: 'Get today productivity report across tasks, focus, habits, water, and sleep.',
    parameters: { type: Type.OBJECT, properties: { date: { type: Type.STRING } } },
  },
  {
    name: 'getWeeklyReport',
    description: 'Get 7-day productivity summary.',
    parameters: { type: Type.OBJECT, properties: { includeDetails: { type: Type.BOOLEAN } } },
  },
  {
    name: 'getMonthlyReport',
    description: 'Get 30-day productivity summary.',
    parameters: { type: Type.OBJECT, properties: { includeDetails: { type: Type.BOOLEAN } } },
  },
  // Settings
  {
    name: 'updateSettings',
    description: 'Update app settings like pomodoroDuration, theme, language, or userName.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        theme: { type: Type.STRING, description: 'dark or light' },
        language: { type: Type.STRING, description: 'ar or en' },
        userName: { type: Type.STRING },
        pomodoroDuration: { type: Type.NUMBER },
        shortBreakDuration: { type: Type.NUMBER },
        longBreakDuration: { type: Type.NUMBER },
      },
    },
  },
  {
    name: 'getSettings',
    description: 'Read current Nuvio user settings.',
    parameters: { type: Type.OBJECT, properties: { section: { type: Type.STRING } } },
  },
];

function evaluateQueryTool(name: string, args: Record<string, unknown>, state: NuvioWorkspaceState): Record<string, unknown> {
  const today = getTodayKey();
  switch (name) {
    case 'listTasks': {
      const filter = String(args.filter || 'all').toLowerCase();
      const filtered = state.tasks.filter((t) => {
        const overdue = isTaskOverdue(t, today);
        if (filter === 'today') return t.dueDate === today || t.startDate === today;
        if (filter === 'pending') return t.status === 'pending' && !overdue;
        if (filter === 'in_progress') return t.status === 'in_progress';
        if (filter === 'completed') return t.status === 'completed';
        if (filter === 'overdue') return overdue;
        return true;
      });
      return {
        count: filtered.length,
        tasks: filtered.slice(0, 25).map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          status: isTaskOverdue(t, today) ? 'overdue' : t.status,
          dueDate: t.dueDate,
          startTime: t.startTime,
          estimatedDuration: t.estimatedDuration,
          category: t.category,
        })),
      };
    }

    case 'searchTasks': {
      const q = String(args.query || '').toLowerCase();
      const matches = state.tasks.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
      );
      return { count: matches.length, tasks: matches.slice(0, 15) };
    }

    case 'getFocusStats': {
      const period = String(args.period || 'all');
      const weekKeys = new Set(getLastNDaysKeys(7));
      const relevant = state.focusSessions.filter((s) => {
        const day = s.completedAt.slice(0, 10);
        if (period === 'today') return day === today;
        if (period === 'week') return weekKeys.has(day);
        return true;
      });
      const focusSessions = relevant.filter((s) => s.mode === 'pomodoro');
      const breakSessions = relevant.filter((s) => s.mode !== 'pomodoro');
      return {
        focusSessionsCount: focusSessions.length,
        totalFocusMinutes: focusSessions.reduce((a, b) => a + b.durationMinutes, 0),
        totalBreakMinutes: breakSessions.reduce((a, b) => a + b.durationMinutes, 0),
        configuredPomodoroMinutes: state.settings.focusDurations.pomodoro,
      };
    }

    case 'getHabitStats': {
      return {
        count: state.habits.length,
        habits: state.habits.map((h) => ({
          id: h.id,
          name: h.name,
          dailyTarget: h.dailyTarget,
          unit: h.unit,
          todayProgress: h.logs[today] ?? 0,
        })),
      };
    }

    case 'listCalendarEvents': {
      const targetDate = typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date) ? args.date : today;
      const items = state.tasks.filter((t) => t.dueDate === targetDate || t.startDate === targetDate);
      return { date: targetDate, count: items.length, events: items };
    }

    case 'searchNotes': {
      const q = String(args.query || '').toLowerCase();
      const matches = state.notes.filter(
        (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
      );
      return { count: matches.length, notes: matches.slice(0, 10) };
    }

    case 'getWaterStats': {
      const d = typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date) ? args.date : today;
      const totalMl = state.water.logs.filter((l) => l.date === d).reduce((sum, l) => sum + l.amountMl, 0);
      return {
        date: d,
        totalMl,
        dailyTargetMl: state.water.dailyTargetMl,
        percent: Math.round((totalMl / Math.max(1, state.water.dailyTargetMl)) * 100),
      };
    }

    case 'getSleepStats': {
      const recent = state.sleepRecords.slice(0, 7);
      const avgMinutes = recent.length
        ? Math.round(recent.reduce((a, b) => a + b.durationMinutes, 0) / recent.length)
        : 0;
      return { count: state.sleepRecords.length, averageMinutes: avgMinutes, recentRecords: recent };
    }

    case 'getDailyReport': {
      const todayTasks = state.tasks.filter((t) => t.dueDate === today || t.startDate === today);
      const completedToday = state.tasks.filter((t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === today);
      const overdue = state.tasks.filter((t) => isTaskOverdue(t, today));
      const focusToday = state.focusSessions
        .filter((s) => s.mode === 'pomodoro' && s.completedAt.slice(0, 10) === today)
        .reduce((a, b) => a + b.durationMinutes, 0);
      const waterTodayMl = state.water.logs.filter((l) => l.date === today).reduce((a, b) => a + b.amountMl, 0);
      return {
        date: today,
        totalTasksToday: todayTasks.length,
        completedToday: completedToday.length,
        overdueTasksCount: overdue.length,
        focusMinutesToday: focusToday,
        waterTodayMl,
        waterTargetMl: state.water.dailyTargetMl,
        habitsCompletedToday: state.habits.filter((h) => (h.logs[today] ?? 0) >= h.dailyTarget).length,
        totalHabits: state.habits.length,
      };
    }

    case 'getWeeklyReport':
    case 'getMonthlyReport': {
      const days = name === 'getMonthlyReport' ? 30 : 7;
      const keys = new Set(getLastNDaysKeys(days));
      const completed = state.tasks.filter((t) => t.status === 'completed' && t.completedAt && keys.has(t.completedAt.slice(0, 10)));
      const overdue = state.tasks.filter((t) => isTaskOverdue(t, today));
      const focusSessions = state.focusSessions.filter((s) => s.mode === 'pomodoro' && keys.has(s.completedAt.slice(0, 10)));
      const totalFocusMinutes = focusSessions.reduce((a, b) => a + b.durationMinutes, 0);
      return {
        periodDays: days,
        totalTasks: state.tasks.length,
        completedInPeriod: completed.length,
        overdueCount: overdue.length,
        focusSessionsCount: focusSessions.length,
        totalFocusMinutes,
        totalFocusHours: Math.round((totalFocusMinutes / 60) * 10) / 10,
      };
    }

    case 'getSettings': {
      return state.settings as unknown as Record<string, unknown>;
    }

    default:
      return { error: 'Unsupported query tool' };
  }
}

const QUERY_TOOLS = new Set([
  'listTasks',
  'searchTasks',
  'getFocusStats',
  'getHabitStats',
  'listCalendarEvents',
  'searchNotes',
  'getWaterStats',
  'getSleepStats',
  'getDailyReport',
  'getWeeklyReport',
  'getMonthlyReport',
  'getSettings',
]);

function buildSystemInstruction(
  skill: AiSkillId,
  memoryEnabled: boolean,
  memorySummary: string,
  state: NuvioWorkspaceState
): string {
  const skillGuidance: Record<AiSkillId, string> = {
    planning: 'Skill Mode: Planning & Organization. Prioritize tasks clearly, schedule realistically, and organize daily workflows.',
    study: 'Skill Mode: Study Coach. Help structure study blocks, active recall plans, Pomodoro focus sessions, and exam prep.',
    writing: 'Skill Mode: Writing & Editing. Draft clean, articulate Arabic/English notes, summaries, and structured outlines.',
    expert: 'Skill Mode: Nuvio Application Expert. Guide the user efficiently through Nuvio modules and execute actions smoothly.',
  };

  const today = getTodayKey();
  const pendingCount = state.tasks.filter((t) => t.status !== 'completed').length;
  const overdueCount = state.tasks.filter((t) => isTaskOverdue(t, today)).length;

  return [
    'You are AI Nuvio, the intelligent assistant embedded inside Nuvio Personal Productivity OS.',
    'Personality: Professional, intelligent, concise, organized, context-aware, natural in Arabic (both Modern Standard Arabic and Egyptian Arabic) and English.',
    'Match the user language naturally. If the user writes in Egyptian Arabic, reply concisely in natural Arabic.',
    `Today is ${today}. User settings language: ${state.settings.language}. Pending tasks: ${pendingCount}, Overdue tasks: ${overdueCount}, Habits: ${state.habits.length}, Notes: ${state.notes.length}.`,
    skillGuidance[skill],
    memoryEnabled && memorySummary.trim()
      ? `User Preferences / Memory Summary:\n${memorySummary.trim()}`
      : '',
    'Rules:',
    '1. Whenever the user asks to create, update, complete, delete, start/pause focus, log water/sleep, read tasks/reports, or change settings, ALWAYS invoke the corresponding function tools rather than only replying with text.',
    '2. If the user pastes a schedule, timetable, table, agenda, or a list containing multiple activities, create every single row as a task using createTasksBatch. Do not decide what counts as work or study: breaks, prayers, shopping, exercise, meals, sleep, transport, appointments, and free time must all be included. Preserve the original order and include each row exactly once. Never stop after the first few rows. If a time is relative (after prayer, after that, until sunset), keep the timing phrase in the description instead of dropping the row.',
    '3. Distinguish Tasks from Calendar: if the user asks to create a task, use createTask. If the user asks to put/schedule an existing or just-mentioned task in the calendar (including short Egyptian Arabic follow-ups like خده في الجدول، حطه في التقويم، دخله الجدول، نزله في الجدول), resolve what "it" refers to from recent conversation history and call createCalendarEvent. If the date is omitted, use today. If the time is omitted, leave it empty. Never reply as if scheduled unless the calendar tool was actually called successfully.',
    '3. If the user requests multiple independent actions, call all needed tools cleanly.',
    '4. Never fabricate statistics or tasks. Use listTasks / getDailyReport / getWeeklyReport to inspect real user data.',
    '5. For destructive actions (deleteTask, deleteHabit, deleteNote), calling the tool will pause for user confirmation automatically—explain clearly what awaits confirmation.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export interface AiChatResult {
  reply: string;
  executedActions: Array<{
    actionId: string;
    toolName: string;
    summary: string;
    args: Record<string, unknown>;
  }>;
  pendingConfirmations: Array<{
    actionId: string;
    toolName: string;
    summary: string;
    args: Record<string, unknown>;
  }>;
}

export async function runAiNuvioTurn(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  skill: AiSkillId;
  memoryEnabled: boolean;
  memorySummary: string;
  state: NuvioWorkspaceState;
}): Promise<AiChatResult> {
  const scheduleIntent = /(?:جدول|الجدول|مواعيد اليوم|التقويم|calendar|timetable|schedule)/i.test(params.message)
    && /(?:ضيف|أضف|اضف|ضيفه|أضفه|أضفها|خد|خده|خدها|دخّل|دخله|دخلها|حط|حطه|حطها|نزّل|نزله|نزّلها|اعمل|أنشئ|انشئ|سجل|create|add|put|save|في المهام|في الجدول)/i.test(params.message);
  const parsedSchedule = scheduleIntent ? parseScheduleRows(params.message) : [];
  if (parsedSchedule.length >= 4) {
    const outcome = applyToolActionToState(params.state, { toolName: 'createTasksBatch', args: { tasks: parsedSchedule } });
    if (outcome.ok) {
      const actionId = 'act_schedule_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      return {
        reply: params.state.settings.language === 'ar' ? 'تمت إضافة الجدول بالكامل: ' + parsedSchedule.length + ' مهمة.' : 'The full schedule was added: ' + parsedSchedule.length + ' tasks.',
        executedActions: [{ actionId, toolName: 'createTasksBatch', summary: outcome.summary, args: { tasks: parsedSchedule } }],
        pendingConfirmations: [],
      };
    }
  }

  const ai = getAiClient();
  let workingState = params.state;
  const executedActions: AiChatResult['executedActions'] = [];
  const pendingConfirmations: AiChatResult['pendingConfirmations'] = [];

  const contents: Content[] = params.history.slice(-12).map((msg) => ({
    role: msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));
  contents.push({
    role: 'user',
    parts: [{ text: params.message }],
  });

  const systemInstruction = buildSystemInstruction(
    params.skill,
    params.memoryEnabled,
    params.memorySummary,
    workingState
  );

  let finalReply = '';
  const maxSteps = 3;

  for (let step = 0; step < maxSteps; step++) {
    const requestConfig = {
      systemInstruction,
      tools: [{ functionDeclarations: NUVIO_TOOL_DECLARATIONS }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    };

    const generateWithTimeout = async (model: string, timeoutMs: number) => {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          ai.models.generateContent({ model, contents, config: requestConfig }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => {
              controller.abort();
              reject(new Error('AI_TIMEOUT'));
            }, timeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    let response;
    try {
      response = await generateWithTimeout('gemini-3.8-flash', 18000);
    } catch (primaryError) {
      const errorText = String(primaryError) + ' ' + JSON.stringify(primaryError);
      const transientFailure = /AI_TIMEOUT|503|504|429|UNAVAILABLE|RESOURCE_EXHAUSTED|temporar|high demand|overload/i.test(errorText);
      if (!transientFailure) throw primaryError;

      console.warn('Primary Gemini model unavailable; trying fallback model.', errorText.slice(0, 500));
      response = await generateWithTimeout('gemini-3.5-flash-lite', 14000);
    }

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (!functionCalls || functionCalls.length === 0) {
      finalReply = (response.text || '').trim();
      break;
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const responseParts: Part[] = [];

    for (const call of functionCalls) {
      const toolName = call.name || '';
      const args = (call.args || {}) as Record<string, unknown>;
      const actionId = `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

      if (QUERY_TOOLS.has(toolName)) {
        const result = evaluateQueryTool(toolName, args, workingState);
        responseParts.push({
          functionResponse: {
            id: call.id,
            name: toolName,
            response: result,
          },
        });
      } else if (DESTRUCTIVE_TOOLS.has(toolName)) {
        const targetLabel = String(args.titleQuery || args.nameQuery || args.taskId || args.habitId || args.noteId || '');
        const summary =
          workingState.settings.language === 'ar'
            ? `تأكيد مطلوب: ${toolName} (${targetLabel || 'عنصر'})`
            : `Confirmation required: ${toolName} (${targetLabel || 'item'})`;
        pendingConfirmations.push({
          actionId,
          toolName,
          summary,
          args,
        });
        responseParts.push({
          functionResponse: {
            id: call.id,
            name: toolName,
            response: {
              status: 'awaiting_user_confirmation',
              message: 'Destructive action paused for explicit user confirmation.',
            },
          },
        });
      } else {
        const outcome = applyToolActionToState(workingState, { toolName, args });
        if (outcome.ok) {
          workingState = outcome.nextState;
          executedActions.push({
            actionId,
            toolName,
            summary: outcome.summary,
            args,
          });
        }
        responseParts.push({
          functionResponse: {
            id: call.id,
            name: toolName,
            response: { ok: outcome.ok, summary: outcome.summary },
          },
        });
      }
    }

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  if (!finalReply) {
    if (executedActions.length > 0) {
      finalReply = executedActions.map((a) => `• ${a.summary}`).join('\n');
    } else if (pendingConfirmations.length > 0) {
      finalReply =
        workingState.settings.language === 'ar'
          ? 'يرجى تأكيد الإجراء الحساس أدناه قبل تنفيذه.'
          : 'Please confirm the destructive action below before proceeding.';
    } else {
      finalReply =
        workingState.settings.language === 'ar'
          ? 'تمت معالجة طلبك.'
          : 'Your request has been processed.';
    }
  }

  return {
    reply: finalReply,
    executedActions,
    pendingConfirmations,
  };
}
