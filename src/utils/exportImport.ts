import type { NuvioWorkspaceState } from '../types/nuvio';

export function exportWorkspaceJson(state: NuvioWorkspaceState): void {
  const payload = {
    app: 'Nuvio',
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nuvio-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateImportedWorkspace(raw: unknown): {
  valid: boolean;
  data?: NuvioWorkspaceState;
  error?: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Invalid JSON structure.' };
  }

  const candidate = ('data' in raw && raw.data && typeof raw.data === 'object'
    ? raw.data
    : raw) as Partial<NuvioWorkspaceState>;

  if (
    !Array.isArray(candidate.tasks) ||
    !Array.isArray(candidate.habits) ||
    !Array.isArray(candidate.notes) ||
    !Array.isArray(candidate.sleepRecords) ||
    !candidate.water ||
    !Array.isArray(candidate.water.logs) ||
    !candidate.settings
  ) {
    return { valid: false, error: 'Missing required Nuvio workspace collections.' };
  }

  // Basic sanitization of task objects
  for (const t of candidate.tasks) {
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || typeof t.title !== 'string') {
      return { valid: false, error: 'Invalid task record in backup file.' };
    }
  }

  return { valid: true, data: candidate as NuvioWorkspaceState };
}
