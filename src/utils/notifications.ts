export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

let sharedAudioCtx: AudioContext | null = null;
let titleResetTimer: number | null = null;
let originalDocTitle = '';

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function unlockAudioContext() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

export function playAlertChime(kind: 'focus' | 'task' | 'prayer' | 'info' = 'focus') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes =
      kind === 'focus'
        ? [523.25, 659.25, 783.99]
        : kind === 'prayer'
          ? [440, 554.37, 659.25]
          : kind === 'task'
            ? [587.33, 880]
            : [659.25];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.11;
      const dur = 0.45;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    });
  } catch {
    // Audio playback optional
  }
}

export function getNotificationPermissionStatus(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission || 'denied';
  }
}

export function flashDocumentTitle(alertText: string) {
  if (typeof document === 'undefined') return;
  if (!originalDocTitle) {
    originalDocTitle = document.title;
  }
  if (titleResetTimer !== null) {
    window.clearTimeout(titleResetTimer);
  }
  document.title = `🔔 ${alertText}`;
  titleResetTimer = window.setTimeout(() => {
    if (originalDocTitle) {
      document.title = originalDocTitle;
    }
    titleResetTimer = null;
  }, 4500);
}

export function sendSystemNotification(title: string, body: string, tag?: string): boolean {
  flashDocumentTitle(body);
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  try {
    const n = new Notification(title, {
      body,
      tag: tag || `nuvio_${Date.now()}`,
      silent: true,
    });
    n.onclick = () => {
      try {
        window.focus();
        n.close();
      } catch {
        // ignore
      }
    };
    return true;
  } catch {
    return false;
  }
}
