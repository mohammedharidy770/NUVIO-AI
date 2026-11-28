import React, { useEffect, useMemo, useState } from 'react';
import { Compass, MapPin } from 'lucide-react';
import { useNuvio } from '../../store/NuvioContext';
import type { PrayerMethodId } from '../../types/nuvio';
import { computePrayerSchedule, PRAYER_METHODS, PRESET_CITIES } from '../../utils/prayer';
import { Button, Card, SelectField } from '../ui/Primitives';

export function PrayerView() {
  const { state, updatePrayerConfig, pushToast } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const [now, setNow] = useState(() => new Date());
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const schedule = useMemo(() => computePrayerSchedule(state.prayer, now, lang), [state.prayer, now, lang]);

  // Estimate elapsed fraction between previous prayer and next prayer for the hero progress bar
  const intervalProgressPct = useMemo(() => {
    const items = schedule.items;
    if (!items.length) return 35;
    const nextIdx = items.findIndex((i) => i.isNext);
    if (nextIdx <= 0) return 45;
    const prevDate = items[nextIdx - 1].time;
    const nextDate = items[nextIdx].time;
    const totalMs = nextDate.getTime() - prevDate.getTime();
    if (totalMs <= 0) return 50;
    const elapsedMs = now.getTime() - prevDate.getTime();
    return Math.min(100, Math.max(4, Math.round((elapsedMs / totalMs) * 100)));
  }, [schedule.items, now]);

  const handleCitySelect = (cityId: string) => {
    const city = PRESET_CITIES.find((c) => c.id === cityId);
    if (!city) return;
    updatePrayerConfig({
      cityId: city.id,
      cityNameAr: city.nameAr,
      cityNameEn: city.nameEn,
      latitude: city.latitude,
      longitude: city.longitude,
      timezone: city.timezone,
      method: city.defaultMethod,
      useGeolocation: false,
    });
  };

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      pushToast(isAr ? 'المتصفح لا يدعم تحديد الموقع التلقائي' : 'Geolocation is not supported', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || state.prayer.timezone;
        updatePrayerConfig({
          cityId: 'custom',
          cityNameAr: isAr ? 'موقعي الحالي' : 'Current Location',
          cityNameEn: 'Current Location',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          timezone: tz,
          useGeolocation: true,
        });
        setLocating(false);
        pushToast(isAr ? 'تم تحديث مواقيت الصلاة حسب موقعك' : 'Prayer times updated to your location', 'success');
      },
      () => {
        setLocating(false);
        pushToast(
          isAr
            ? 'تعذر الوصول للموقع. يمكنك اختيار المدينة يدوياً.'
            : 'Location access denied. Select a city manually.',
          'warning'
        );
      },
      { timeout: 10000 }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
            {isAr ? 'مواقيت الصلاة' : 'Prayer Times'}
          </h2>
          <p className="text-xs text-[#6b7280] dark:text-[#a3a3a3]">
            {isAr ? state.prayer.cityNameAr : state.prayer.cityNameEn} ·{' '}
            <span className="font-mono-tabular">
              {state.prayer.latitude.toFixed(2)}, {state.prayer.longitude.toFixed(2)}
            </span>{' '}
            · {state.prayer.timezone}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={handleDetectLocation} disabled={locating}>
          <MapPin className="w-4 h-4 text-[#dc2626] dark:text-[#ef4444]" />
          <span>{locating ? (isAr ? 'جاري التحديد...' : 'Locating...') : isAr ? 'تحديد موقعي' : 'Use My Location'}</span>
        </Button>
      </div>

      {/* Original Nuvio Crimson Gradient Next Prayer Hero Card */}
      <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#dc2626] to-[#991b1b] text-white p-6 sm:p-7 shadow-[0_8px_24px_rgba(220,38,38,0.25)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-[14px] bg-white/15 text-white flex items-center justify-center shrink-0">
              <Compass className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs text-white/80 block mb-0.5">
                {isAr ? 'الصلاة القادمة' : 'Next Prayer'}
              </span>
              <p className="text-2xl font-bold text-white">
                {isAr ? schedule.nextPrayer.nameAr : schedule.nextPrayer.nameEn} ·{' '}
                <span className="font-mono-tabular">{schedule.nextPrayer.formattedTime}</span>
              </p>
            </div>
          </div>
          <div className="text-start sm:text-end">
            <span className="text-xs text-white/80 block mb-0.5">
              {isAr ? 'الوقت المتبقي' : 'Time Remaining'}
            </span>
            <span className="text-3xl sm:text-4xl font-bold font-mono-tabular text-white tracking-tight">
              {schedule.countdownText}
            </span>
          </div>
        </div>

        {/* Bottom Progress Track */}
        <div className="mt-5 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-white/85 rounded-full transition-all duration-500"
            style={{ width: `${intervalProgressPct}%` }}
          />
        </div>
      </div>

      {/* Configuration */}
      <Card className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SelectField
          label={isAr ? 'المدينة' : 'City'}
          value={state.prayer.cityId}
          onChange={(e) => handleCitySelect(e.target.value)}
        >
          {state.prayer.cityId === 'custom' && (
            <option value="custom">{isAr ? 'موقعي الحالي (GPS)' : 'Current Location (GPS)'}</option>
          )}
          {PRESET_CITIES.map((c) => (
            <option key={c.id} value={c.id}>
              {isAr ? `${c.nameAr} — ${c.countryAr}` : `${c.nameEn}, ${c.countryEn}`}
            </option>
          ))}
        </SelectField>

        <SelectField
          label={isAr ? 'طريقة الحساب' : 'Calculation Method'}
          value={state.prayer.method}
          onChange={(e) => updatePrayerConfig({ method: e.target.value as PrayerMethodId })}
        >
          {PRAYER_METHODS.map((m) => (
            <option key={m.id} value={m.id}>
              {isAr ? m.labelAr : m.labelEn}
            </option>
          ))}
        </SelectField>

        <SelectField
          label={isAr ? 'المذهب (لصلاة العصر)' : 'Asr Juristic Method'}
          value={state.prayer.madhab}
          onChange={(e) => updatePrayerConfig({ madhab: e.target.value as 'Shafi' | 'Hanafi' })}
        >
          <option value="Shafi">{isAr ? 'الجمهور (شافعي / مالكي / حنبلي)' : 'Standard (Shafi / Maliki / Hanbali)'}</option>
          <option value="Hanafi">{isAr ? 'الحنفي' : 'Hanafi'}</option>
        </SelectField>
      </Card>

      {/* Schedule Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {schedule.items.map((item) => (
          <Card
            key={item.key}
            className={`relative overflow-hidden text-center py-5 transition-all ${
              item.isNext
                ? 'border-[#dc2626] dark:border-[#ef4444] shadow-[0_6px_18px_rgba(220,38,38,0.14)]'
                : ''
            }`}
          >
            {item.isNext && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#dc2626] to-[#f87171]"
              />
            )}
            <span
              className={`text-xs block mb-1.5 ${
                item.isNext
                  ? 'text-[#dc2626] dark:text-[#ef4444] font-semibold'
                  : 'text-[#6b7280] dark:text-[#a3a3a3]'
              }`}
            >
              {isAr ? item.nameAr : item.nameEn}
            </span>
            <span className="text-xl font-bold font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
              {item.formattedTime}
            </span>
          </Card>
        ))}
      </div>
    </div>
  );
}
