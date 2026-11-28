import React, { useMemo, useState } from 'react';
import { Edit3, Moon, Plus, Star, Trash2 } from 'lucide-react';
import { useNuvio } from '../../store/NuvioContext';
import type { SleepQuality, SleepRecord } from '../../types/nuvio';
import {
  calculateSleepDurationMinutes,
  formatDuration,
  getAverageSleepMinutes,
  getLastNDaysKeys,
  getTodayKey,
} from '../../utils/dates';
import { SimpleBarChart } from '../ui/Charts';
import { Button, Card, ConfirmDialog, EmptyState, InputField, Modal, SelectField } from '../ui/Primitives';

const QUALITY_STARS: Record<SleepQuality, number> = {
  poor: 1,
  fair: 2,
  good: 3,
  excellent: 4,
};

export function SleepView() {
  const { state, createSleepRecord, updateSleepRecord, deleteSleepRecord, pushToast } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SleepRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SleepRecord | null>(null);

  const [date, setDate] = useState(getTodayKey());
  const [bedtime, setBedtime] = useState('23:30');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [quality, setQuality] = useState<SleepQuality>('good');
  const [notes, setNotes] = useState('');

  const previewDuration = calculateSleepDurationMinutes(bedtime, wakeTime);

  const openNew = () => {
    setEditing(null);
    setDate(getTodayKey());
    setBedtime('23:30');
    setWakeTime('07:00');
    setQuality('good');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (r: SleepRecord) => {
    setEditing(r);
    setDate(r.date);
    setBedtime(r.bedtime);
    setWakeTime(r.wakeTime);
    setQuality(r.quality);
    setNotes(r.notes);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const durationMinutes = calculateSleepDurationMinutes(bedtime, wakeTime);
    if (editing) {
      updateSleepRecord(editing.id, { date, bedtime, wakeTime, durationMinutes, quality, notes: notes.trim() });
      pushToast(isAr ? 'تم تحديث سجل النوم' : 'Sleep record updated', 'success');
    } else {
      createSleepRecord({ date, bedtime, wakeTime, durationMinutes, quality, notes: notes.trim() });
      pushToast(isAr ? 'تم تسجيل النوم بنجاح' : 'Sleep record added', 'success');
    }
    setModalOpen(false);
  };

  const avgMinutes = useMemo(() => getAverageSleepMinutes(state.sleepRecords), [state.sleepRecords]);

  const weeklyBars = useMemo(() => {
    const keys = getLastNDaysKeys(7);
    return keys.map((k) => {
      const rec = state.sleepRecords.find((r) => r.date === k);
      return {
        label: k.slice(5),
        value: rec ? Math.round((rec.durationMinutes / 60) * 10) / 10 : 0,
      };
    });
  }, [state.sleepRecords]);

  const qualityCounts = useMemo(() => {
    const counts = { poor: 0, fair: 0, good: 0, excellent: 0 };
    for (const r of state.sleepRecords) counts[r.quality]++;
    return counts;
  }, [state.sleepRecords]);

  const qualityLabel = (q: SleepQuality) => {
    if (isAr) {
      if (q === 'excellent') return 'ممتاز';
      if (q === 'good') return 'جيد';
      if (q === 'fair') return 'متوسط';
      return 'ضعيف';
    }
    return q.charAt(0).toUpperCase() + q.slice(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
          {isAr ? 'متتبع النوم' : 'Sleep Tracker'}
        </h2>
        <Button variant="primary" onClick={openNew}>
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'تسجيل نوم' : 'Log Sleep'}</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Violet Sleep Summary Card */}
        <Card elevated className="lg:col-span-4 relative overflow-hidden space-y-4">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -end-12 w-40 h-40 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(139, 92, 246, 0.16) 0%, transparent 70%)',
            }}
          />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div>
              <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block mb-1">
                {isAr ? 'متوسط مدة النوم' : 'Average Sleep Duration'}
              </span>
              <span className="text-3xl font-bold font-mono-tabular text-[#8b5cf6] dark:text-[#a78bfa]">
                {state.sleepRecords.length ? formatDuration(avgMinutes, lang) : '—'}
              </span>
            </div>
            <div className="w-11 h-11 rounded-[12px] bg-[#8b5cf6]/12 border border-[#8b5cf6]/25 text-[#8b5cf6] dark:text-[#a78bfa] flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-2 gap-2.5 text-xs pt-3 border-t border-[#e5e7eb] dark:border-[#262626]">
            <div className="p-2.5 rounded-lg bg-[#f9fafb] dark:bg-[#1a1a1a]">
              <span className="text-[#6b7280] dark:text-[#737373]">{isAr ? 'ممتاز:' : 'Excellent:'}</span>{' '}
              <span className="font-mono-tabular font-semibold text-[#10b981]">{qualityCounts.excellent}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#f9fafb] dark:bg-[#1a1a1a]">
              <span className="text-[#6b7280] dark:text-[#737373]">{isAr ? 'جيد:' : 'Good:'}</span>{' '}
              <span className="font-mono-tabular font-semibold text-[#8b5cf6] dark:text-[#a78bfa]">{qualityCounts.good}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#f9fafb] dark:bg-[#1a1a1a]">
              <span className="text-[#6b7280] dark:text-[#737373]">{isAr ? 'متوسط:' : 'Fair:'}</span>{' '}
              <span className="font-mono-tabular font-semibold text-[#f59e0b]">{qualityCounts.fair}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#f9fafb] dark:bg-[#1a1a1a]">
              <span className="text-[#6b7280] dark:text-[#737373]">{isAr ? 'ضعيف:' : 'Poor:'}</span>{' '}
              <span className="font-mono-tabular font-semibold text-[#ef4444]">{qualityCounts.poor}</span>
            </div>
          </div>
        </Card>

        {/* Violet 7-Day Sleep Vertical Bar Chart */}
        <Card className="lg:col-span-8">
          <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] mb-2">
            {isAr ? 'ساعات النوم (آخر 7 أيام)' : '7-Day Sleep Duration (Hours)'}
          </h3>
          <SimpleBarChart
            data={weeklyBars}
            unit={isAr ? ' س' : 'h'}
            colorClass="bg-gradient-to-t from-[#7c3aed] to-[#a78bfa]"
            emptyText={isAr ? 'لا توجد سجلات نوم' : 'No sleep data yet'}
          />
        </Card>
      </div>

      {state.sleepRecords.length === 0 ? (
        <EmptyState
          icon={<Moon className="w-5 h-5" />}
          title={isAr ? 'لا توجد سجلات نوم بعد' : 'No sleep records yet'}
          action={
            <Button variant="primary" size="sm" onClick={openNew}>
              {isAr ? 'إضافة سجل نوم' : 'Add Sleep Record'}
            </Button>
          }
        />
      ) : (
        <Card className="p-0 overflow-hidden divide-y divide-[#e5e7eb] dark:divide-[#262626]">
          {state.sleepRecords.map((rec) => {
            const stars = QUALITY_STARS[rec.quality];
            return (
              <div key={rec.id} className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#f9fafb] dark:hover:bg-[#1a1a1a]/60 transition-colors">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#111827] dark:text-[#f5f5f5]">
                    <span className="font-mono-tabular">{rec.date}</span>
                    <span>·</span>
                    <span className="font-mono-tabular text-[#8b5cf6] dark:text-[#a78bfa]">
                      {formatDuration(rec.durationMinutes, lang)}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#f59e0b]">
                      <Star className="w-3.5 h-3.5 fill-[#f59e0b] text-[#f59e0b]" />
                      <span>{qualityLabel(rec.quality)}</span>
                      <span className="font-mono-tabular opacity-80">({stars}/4)</span>
                    </span>
                  </div>
                  <p className="text-xs text-[#6b7280] dark:text-[#737373] font-mono-tabular mt-0.5">
                    {rec.bedtime} → {rec.wakeTime}
                    {rec.notes ? ` · ${rec.notes}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(rec)}
                    className="p-2 rounded-lg text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5] cursor-pointer transition-colors"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(rec)}
                    className="p-2 rounded-lg text-[#6b7280] dark:text-[#737373] hover:text-[#ef4444] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? (isAr ? 'تعديل سجل النوم' : 'Edit Sleep Record') : isAr ? 'تسجيل نوم جديد' : 'Log Sleep'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <InputField type="date" label={isAr ? 'التاريخ' : 'Date'} value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <InputField
              type="time"
              label={isAr ? 'وقت النوم' : 'Bedtime'}
              value={bedtime}
              onChange={(e) => setBedtime(e.target.value)}
            />
            <InputField
              type="time"
              label={isAr ? 'وقت الاستيقاظ' : 'Wake-up Time'}
              value={wakeTime}
              onChange={(e) => setWakeTime(e.target.value)}
            />
          </div>
          <div className="p-3 rounded-lg bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] text-xs flex items-center justify-between">
            <span className="text-[#6b7280] dark:text-[#a3a3a3]">{isAr ? 'المدة المحسوبة' : 'Calculated Duration'}</span>
            <span className="font-mono-tabular font-semibold text-[#8b5cf6] dark:text-[#a78bfa]">
              {formatDuration(previewDuration, lang)}
            </span>
          </div>
          <SelectField
            label={isAr ? 'جودة النوم' : 'Sleep Quality'}
            value={quality}
            onChange={(e) => setQuality(e.target.value as SleepQuality)}
          >
            <option value="excellent">{isAr ? 'ممتاز' : 'Excellent'}</option>
            <option value="good">{isAr ? 'جيد' : 'Good'}</option>
            <option value="fair">{isAr ? 'متوسط' : 'Fair'}</option>
            <option value="poor">{isAr ? 'ضعيف' : 'Poor'}</option>
          </SelectField>
          <InputField
            label={isAr ? 'ملاحظات اختيارية' : 'Optional Notes'}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e5e7eb] dark:border-[#262626]">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </Button>
            <Button type="submit" variant="primary">
              {editing ? (isAr ? 'حفظ' : 'Save') : isAr ? 'تسجيل' : 'Save Record'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={isAr ? 'حذف سجل النوم' : 'Delete Sleep Record'}
        message={isAr ? `هل تريد حذف سجل يوم ${deleteTarget?.date}؟` : `Delete sleep record for ${deleteTarget?.date}?`}
        confirmLabel={isAr ? 'حذف' : 'Delete'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteSleepRecord(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
