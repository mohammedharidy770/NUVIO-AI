import type { NuvioWorkspaceState } from '../types/nuvio';

export const DEFAULT_AI_MEMORY = '';

export function createInitialWorkspaceState(): NuvioWorkspaceState {
  const nowIso = new Date().toISOString();
  const initialConvId = 'conv_welcome';

  return {
    version: 1,
    updatedAt: nowIso,
    tasks: [],
    taskCompletions: [],
    focusTimer: {
      mode: 'pomodoro',
      isRunning: false,
      startedAt: null,
      pausedRemainingMs: 25 * 60 * 1000,
      durationMs: 25 * 60 * 1000,
      linkedTaskId: null,
      lastCompletedEndTs: null,
    },
    focusSessions: [],
    habits: [],
    prayer: {
      cityId: 'cairo',
      cityNameAr: 'القاهرة',
      cityNameEn: 'Cairo',
      latitude: 30.0444,
      longitude: 31.2357,
      timezone: 'Africa/Cairo',
      method: 'Egyptian',
      madhab: 'Shafi',
      useGeolocation: false,
    },
    sleepRecords: [],
    water: {
      dailyTargetMl: 2500,
      unit: 'ml',
      hourlyReminder: false,
      logs: [],
    },
    notes: [],
    ai: {
      activeSkill: 'planning',
      memoryEnabled: false,
      memorySummary: DEFAULT_AI_MEMORY,
      activeConversationId: initialConvId,
      conversations: [
        {
          id: initialConvId,
          title: 'محادثة جديدة',
          createdAt: nowIso,
          updatedAt: nowIso,
          messages: [],
        },
      ],
    },
    settings: {
      theme: 'dark',
      language: 'ar',
      userName: '',
      userAvatar: '',
      sidebarCollapsed: false,
      focusDurations: {
        pomodoro: 25,
        short_break: 5,
        long_break: 15,
      },
      notifications: {
        timer: true,
        tasks: true,
        habits: true,
        water: false,
        prayer: true,
        sound: true,
      },
    },
  };
}
