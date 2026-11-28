import { CalculationMethod, Coordinates, Madhab, Prayer, PrayerTimes } from 'adhan';
import type { Language, PrayerConfig, PrayerMethodId } from '../types/nuvio';

export interface PresetCity {
  id: string;
  nameAr: string;
  nameEn: string;
  countryAr: string;
  countryEn: string;
  latitude: number;
  longitude: number;
  timezone: string;
  defaultMethod: PrayerMethodId;
}

export const PRESET_CITIES: PresetCity[] = [
  { id: 'cairo', nameAr: 'القاهرة', nameEn: 'Cairo', countryAr: 'مصر', countryEn: 'Egypt', latitude: 30.0444, longitude: 31.2357, timezone: 'Africa/Cairo', defaultMethod: 'Egyptian' },
  { id: 'alexandria', nameAr: 'الإسكندرية', nameEn: 'Alexandria', countryAr: 'مصر', countryEn: 'Egypt', latitude: 31.2001, longitude: 29.9187, timezone: 'Africa/Cairo', defaultMethod: 'Egyptian' },
  { id: 'giza', nameAr: 'الجيزة', nameEn: 'Giza', countryAr: 'مصر', countryEn: 'Egypt', latitude: 30.0131, longitude: 31.2089, timezone: 'Africa/Cairo', defaultMethod: 'Egyptian' },
  { id: 'mansoura', nameAr: 'المنصورة', nameEn: 'Mansoura', countryAr: 'مصر', countryEn: 'Egypt', latitude: 31.0409, longitude: 31.3785, timezone: 'Africa/Cairo', defaultMethod: 'Egyptian' },
  { id: 'riyadh', nameAr: 'الرياض', nameEn: 'Riyadh', countryAr: 'السعودية', countryEn: 'Saudi Arabia', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh', defaultMethod: 'UmmAlQura' },
  { id: 'makkah', nameAr: 'مكة المكرمة', nameEn: 'Makkah', countryAr: 'السعودية', countryEn: 'Saudi Arabia', latitude: 21.4225, longitude: 39.8262, timezone: 'Asia/Riyadh', defaultMethod: 'UmmAlQura' },
  { id: 'madinah', nameAr: 'المدينة المنورة', nameEn: 'Madinah', countryAr: 'السعودية', countryEn: 'Saudi Arabia', latitude: 24.5247, longitude: 39.5692, timezone: 'Asia/Riyadh', defaultMethod: 'UmmAlQura' },
  { id: 'jeddah', nameAr: 'جدة', nameEn: 'Jeddah', countryAr: 'السعودية', countryEn: 'Saudi Arabia', latitude: 21.4858, longitude: 39.1925, timezone: 'Asia/Riyadh', defaultMethod: 'UmmAlQura' },
  { id: 'dubai', nameAr: 'دبي', nameEn: 'Dubai', countryAr: 'الإمارات', countryEn: 'UAE', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai', defaultMethod: 'Dubai' },
  { id: 'abudhabi', nameAr: 'أبوظبي', nameEn: 'Abu Dhabi', countryAr: 'الإمارات', countryEn: 'UAE', latitude: 24.4539, longitude: 54.3773, timezone: 'Asia/Dubai', defaultMethod: 'Dubai' },
  { id: 'doha', nameAr: 'الدوحة', nameEn: 'Doha', countryAr: 'قطر', countryEn: 'Qatar', latitude: 25.2854, longitude: 51.531, timezone: 'Asia/Qatar', defaultMethod: 'Qatar' },
  { id: 'kuwait', nameAr: 'الكويت', nameEn: 'Kuwait City', countryAr: 'الكويت', countryEn: 'Kuwait', latitude: 29.3759, longitude: 47.9774, timezone: 'Asia/Kuwait', defaultMethod: 'Kuwait' },
  { id: 'amman', nameAr: 'عمّان', nameEn: 'Amman', countryAr: 'الأردن', countryEn: 'Jordan', latitude: 31.9454, longitude: 35.9284, timezone: 'Asia/Amman', defaultMethod: 'MuslimWorldLeague' },
  { id: 'casablanca', nameAr: 'الدار البيضاء', nameEn: 'Casablanca', countryAr: 'المغرب', countryEn: 'Morocco', latitude: 33.5731, longitude: -7.5898, timezone: 'Africa/Casablanca', defaultMethod: 'MuslimWorldLeague' },
  { id: 'istanbul', nameAr: 'إسطنبول', nameEn: 'Istanbul', countryAr: 'تركيا', countryEn: 'Turkey', latitude: 41.0082, longitude: 28.9784, timezone: 'Europe/Istanbul', defaultMethod: 'MuslimWorldLeague' },
  { id: 'london', nameAr: 'لندن', nameEn: 'London', countryAr: 'المملكة المتحدة', countryEn: 'United Kingdom', latitude: 51.5072, longitude: -0.1276, timezone: 'Europe/London', defaultMethod: 'MuslimWorldLeague' },
];

export const PRAYER_METHODS: { id: PrayerMethodId; labelAr: string; labelEn: string }[] = [
  { id: 'Egyptian', labelAr: 'الهيئة المصرية العامة للمساحة', labelEn: 'Egyptian General Authority of Survey' },
  { id: 'UmmAlQura', labelAr: 'جامعة أم القرى (مكة)', labelEn: 'Umm Al-Qura University, Makkah' },
  { id: 'MuslimWorldLeague', labelAr: 'رابطة العالم الإسلامي', labelEn: 'Muslim World League' },
  { id: 'Dubai', labelAr: 'دائرة الشؤون الإسلامية بدبي', labelEn: 'Dubai' },
  { id: 'Qatar', labelAr: 'قطر', labelEn: 'Qatar' },
  { id: 'Kuwait', labelAr: 'الكويت', labelEn: 'Kuwait' },
  { id: 'NorthAmerica', labelAr: 'الجمعية الإسلامية بأمريكا الشمالية (ISNA)', labelEn: 'ISNA (North America)' },
  { id: 'Karachi', labelAr: 'جامعة العلوم الإسلامية بكراتشي', labelEn: 'University of Islamic Sciences, Karachi' },
];

function getCalculationParams(method: PrayerMethodId, madhab: 'Shafi' | 'Hanafi') {
  const params = (() => {
    switch (method) {
      case 'Egyptian':
        return CalculationMethod.Egyptian();
      case 'UmmAlQura':
        return CalculationMethod.UmmAlQura();
      case 'Dubai':
        return CalculationMethod.Dubai();
      case 'Qatar':
        return CalculationMethod.Qatar();
      case 'Kuwait':
        return CalculationMethod.Kuwait();
      case 'NorthAmerica':
        return CalculationMethod.NorthAmerica();
      case 'Karachi':
        return CalculationMethod.Karachi();
      case 'MuslimWorldLeague':
      default:
        return CalculationMethod.MuslimWorldLeague();
    }
  })();

  params.madhab = madhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  return params;
}

export interface ComputedPrayerItem {
  key: 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  nameAr: string;
  nameEn: string;
  time: Date;
  formattedTime: string;
  isNext: boolean;
}

export interface PrayerScheduleSummary {
  items: ComputedPrayerItem[];
  nextPrayer: ComputedPrayerItem;
  remainingMs: number;
  countdownText: string;
}

export function computePrayerSchedule(
  config: PrayerConfig,
  now = new Date(),
  lang: Language = 'ar'
): PrayerScheduleSummary {
  const coords = new Coordinates(config.latitude, config.longitude);
  const params = getCalculationParams(config.method, config.madhab);
  const todayTimes = new PrayerTimes(coords, now, params);

  let next = todayTimes.nextPrayer(now);
  let targetDate = now;
  let nextPrayerTime: Date | null = null;

  if (next === Prayer.None) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowTimes = new PrayerTimes(coords, tomorrow, params);
    next = Prayer.Fajr;
    targetDate = tomorrow;
    nextPrayerTime = tomorrowTimes.fajr;
  } else {
    nextPrayerTime = todayTimes.timeForPrayer(next);
  }

  const fmt = (dt: Date) =>
    new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: config.timezone || undefined,
    }).format(dt);

  const rawList: { key: ComputedPrayerItem['key']; prayerEnum: (typeof Prayer)[keyof typeof Prayer]; nameAr: string; nameEn: string; time: Date }[] = [
    { key: 'fajr', prayerEnum: Prayer.Fajr, nameAr: 'الفجر', nameEn: 'Fajr', time: todayTimes.fajr },
    { key: 'sunrise', prayerEnum: Prayer.Sunrise, nameAr: 'الشروق', nameEn: 'Sunrise', time: todayTimes.sunrise },
    { key: 'dhuhr', prayerEnum: Prayer.Dhuhr, nameAr: 'الظهر', nameEn: 'Dhuhr', time: todayTimes.dhuhr },
    { key: 'asr', prayerEnum: Prayer.Asr, nameAr: 'العصر', nameEn: 'Asr', time: todayTimes.asr },
    { key: 'maghrib', prayerEnum: Prayer.Maghrib, nameAr: 'المغرب', nameEn: 'Maghrib', time: todayTimes.maghrib },
    { key: 'isha', prayerEnum: Prayer.Isha, nameAr: 'العشاء', nameEn: 'Isha', time: todayTimes.isha },
  ];

  const items: ComputedPrayerItem[] = rawList.map((p) => ({
    key: p.key,
    nameAr: p.nameAr,
    nameEn: p.nameEn,
    time: p.time,
    formattedTime: fmt(p.time),
    isNext: targetDate.getDate() === now.getDate() && p.prayerEnum === next,
  }));

  const nextObj: ComputedPrayerItem =
    items.find((i) => i.isNext) ?? {
      key: 'fajr',
      nameAr: 'الفجر',
      nameEn: 'Fajr',
      time: nextPrayerTime ?? todayTimes.fajr,
      formattedTime: fmt(nextPrayerTime ?? todayTimes.fajr),
      isNext: true,
    };

  const remainingMs = Math.max(0, (nextPrayerTime ?? nextObj.time).getTime() - now.getTime());
  const totalSecs = Math.floor(remainingMs / 1000);
  const hh = String(Math.floor(totalSecs / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSecs % 60).padStart(2, '0');

  return {
    items,
    nextPrayer: nextObj,
    remainingMs,
    countdownText: `${hh}:${mm}:${ss}`,
  };
}
