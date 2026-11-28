import React, { useMemo, useState } from 'react';
import { Droplets, Plus, Trash2 } from 'lucide-react';
import { WEEKDAYS_SHORT } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import type { WaterUnit } from '../../types/nuvio';
import { getLastNDaysKeys, getTodayKey } from '../../utils/dates';
import { SimpleBarChart } from '../ui/Charts';
import { Button, Card, EmptyState, InputField, SelectField, ToggleSwitch } from '../ui/Primitives';

export function WaterView() {
  const { state, addWaterLog, deleteWaterLog, updateWaterConfig, pushToast } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const today = getTodayKey();

  const [customAmount, setCustomAmount] = useState(250);

  const unit = state.water.unit;
  const formatWater = (ml: number) => {
    if (unit === 'L') return `${(ml / 1000).toFixed(2)} ${isAr ? 'لتر' : 'L'}`;
    if (unit === 'cups') return `${(ml / 250).toFixed(1)} ${isAr ? 'كوب' : 'cups'}`;
    return `${ml} ${isAr ? 'مل' : 'ml'}`;
  };

  const todayLogs = useMemo(
    () => state.water.logs.filter((l) => l.date === today),
    [state.water.logs, today]
  );
  const todayTotalMl = todayLogs.reduce((sum, l) => sum + l.amountMl, 0);
  const pct = Math.min(100, Math.round((todayTotalMl / Math.max(1, state.water.dailyTargetMl)) * 100));

  const weeklyData = useMemo(() => {
    const keys = getLastNDaysKeys(7);
    return keys.map((k) => {
      const [y, m, d] = k.split('-').map(Number);
      const wd = new Date(y, m - 1, d).getDay();
      const ml = state.water.logs.filter((l) => l.date === k).reduce((sum, l) => sum + l.amountMl, 0);
      const val =
        unit === 'L' ? Math.round((ml / 1000) * 10) / 10 : unit === 'cups' ? Math.round((ml / 250) * 10) / 10 : ml;
      return { label: WEEKDAYS_SHORT[lang][wd], value: val };
    });
  }, [state.water.logs, unit, lang]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const ml =
      unit === 'L'
        ? Math.round(customAmount * 1000)
        : unit === 'cups'
          ? Math.round(customAmount * 250)
          : Math.round(customAmount);
    if (ml <= 0) return;
    addWaterLog(ml, today);
    pushToast(isAr ? `تمت إضافة ${formatWater(ml)}` : `Added ${formatWater(ml)}`, 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
          {isAr ? 'متتبع شرب المياه' : 'Water Tracker'}
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Animated Sky-Blue Water Bottle Hero & Quick Add */}
        <Card elevated className="lg:col-span-5 relative overflow-hidden space-y-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 end-0 w-56 h-56 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(14, 165, 233, 0.14) 0%, transparent 70%)',
            }}
          />

          <div className="relative z-10 flex items-center justify-between gap-5">
            <div className="space-y-1.5">
              <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] block">
                {isAr ? 'إجمالي اليوم' : "Today's Intake"}
              </span>
              <span className="text-3xl font-bold font-mono-tabular text-[#0284c7] dark:text-[#38bdf8] block">
                {formatWater(todayTotalMl)}
              </span>
              <span className="text-xs text-[#6b7280] dark:text-[#737373] block font-mono-tabular">
                {isAr ? 'الهدف:' : 'Target:'} {formatWater(state.water.dailyTargetMl)}
              </span>
              <span className="inline-block text-sm font-bold font-mono-tabular text-[#0ea5e9] pt-1">
                {pct}%
              </span>
            </div>

            {/* Original Nuvio Animated Water Bottle */}
            <div className="relative flex flex-col items-center shrink-0">
              <div className="w-10 h-3 rounded-t-md bg-[#e5e7eb] dark:bg-[#262626] border-2 border-b-0 border-[#0ea5e9]/50" />
              <div className="relative w-[112px] h-[184px] rounded-[18px_18px_36px_36px] border-[3px] border-[#0ea5e9]/60 bg-[#f9fafb] dark:bg-[#0a0a0a] overflow-hidden shadow-[inset_0_0_18px_rgba(14,165,233,0.12)]">
                <div
                  className="absolute inset-x-0 bottom-0 transition-all duration-700 ease-out"
                  style={{
                    height: `${pct}%`,
                    background: 'linear-gradient(to top, #0ea5e9, #38bdf8)',
                  }}
                >
                  {/* Rising water bubbles */}
                  {pct > 5 && (
                    <>
                      <span
                        className="nuvio-water-bubble absolute bottom-2 start-4 w-2 h-2 rounded-full bg-white/45"
                        style={{ animationDelay: '0s' }}
                      />
                      <span
                        className="nuvio-water-bubble absolute bottom-4 start-12 w-2.5 h-2.5 rounded-full bg-white/35"
                        style={{ animationDelay: '0.7s' }}
                      />
                      <span
                        className="nuvio-water-bubble absolute bottom-3 end-5 w-1.5 h-1.5 rounded-full bg-white/50"
                        style={{ animationDelay: '1.3s' }}
                      />
                    </>
                  )}
                </div>
                <div className="relative z-10 h-full flex items-center justify-center">
                  <span
                    className={`text-lg font-bold font-mono-tabular ${
                      pct > 48 ? 'text-white drop-shadow' : 'text-[#0284c7] dark:text-[#38bdf8]'
                    }`}
                  >
                    {pct}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap gap-2">
            {[250, 350, 500].map((ml) => (
              <Button
                key={ml}
                variant="secondary"
                size="sm"
                onClick={() => {
                  addWaterLog(ml, today);
                  pushToast(isAr ? `تم تسجيل ${ml} مل` : `Added ${ml} ml`, 'success');
                }}
              >
                <Plus className="w-3.5 h-3.5 text-[#0ea5e9] dark:text-[#38bdf8]" />
                <span>
                  +{ml} {isAr ? 'مل' : 'ml'}
                </span>
              </Button>
            ))}
          </div>

          <form
            onSubmit={handleAddCustom}
            className="relative z-10 flex items-end gap-2 pt-3 border-t border-[#e5e7eb] dark:border-[#262626]"
          >
            <div className="flex-1">
              <InputField
                type="number"
                step={unit === 'L' ? '0.1' : '1'}
                min="0.1"
                label={`${isAr ? 'كمية مخصصة' : 'Custom Amount'} (${unit})`}
                value={customAmount}
                onChange={(e) => setCustomAmount(Number(e.target.value))}
              />
            </div>
            <Button type="submit" variant="primary">
              {isAr ? 'إضافة' : 'Add'}
            </Button>
          </form>
        </Card>

        {/* Weekly Hydration & Settings */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <Card>
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] mb-2">
              {isAr ? 'الترطيب خلال الأسبوع' : 'Weekly Hydration Overview'}
            </h3>
            <SimpleBarChart
              data={weeklyData}
              colorClass="bg-gradient-to-t from-[#0ea5e9] to-[#38bdf8]"
              emptyText={isAr ? 'لا توجد بيانات ترطيب' : 'No water data yet'}
            />
          </Card>

          <Card className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                type="number"
                min={250}
                step={100}
                label={isAr ? 'الهدف اليومي (مل)' : 'Daily Target (ml)'}
                value={state.water.dailyTargetMl}
                onChange={(e) => updateWaterConfig({ dailyTargetMl: Math.max(250, Number(e.target.value)) })}
              />
              <SelectField
                label={isAr ? 'وحدة العرض' : 'Unit'}
                value={unit}
                onChange={(e) => updateWaterConfig({ unit: e.target.value as WaterUnit })}
              >
                <option value="ml">{isAr ? 'ملليلتر (ml)' : 'Milliliters (ml)'}</option>
                <option value="L">{isAr ? 'لتر (L)' : 'Liters (L)'}</option>
                <option value="cups">{isAr ? 'كوب (250 مل)' : 'Cups (250 ml)'}</option>
              </SelectField>
            </div>
            <ToggleSwitch
              checked={state.water.hourlyReminder}
              onChange={(checked) => updateWaterConfig({ hourlyReminder: checked })}
              label={isAr ? 'تذكير شرب المياه كل ساعة' : 'Hourly Hydration Reminder'}
            />
          </Card>
        </div>
      </div>

      <Card>
        <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] mb-3">
          {isAr ? 'سجل اليوم' : "Today's History"}
        </h3>
        {todayLogs.length === 0 ? (
          <EmptyState
            icon={<Droplets className="w-5 h-5" />}
            title={isAr ? 'لم يتم تسجيل أي كمية اليوم' : 'No water logged today'}
          />
        ) : (
          <div className="divide-y divide-[#e5e7eb] dark:divide-[#262626]">
            {todayLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-mono-tabular font-medium text-[#111827] dark:text-[#f5f5f5]">
                  {formatWater(log.amountMl)}
                </span>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-[#6b7280] dark:text-[#737373]">
                    {new Date(log.timestamp).toLocaleTimeString(isAr ? 'ar-u-nu-latn' : 'en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteWaterLog(log.id)}
                    className="p-1 text-[#6b7280] dark:text-[#737373] hover:text-[#ef4444] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
