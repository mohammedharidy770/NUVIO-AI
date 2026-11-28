import React, { useRef, useState } from 'react';
import { Bell, Camera, Cloud, Download, LogOut, RefreshCw, Trash2, Upload, Volume2, X } from 'lucide-react';
import { useNuvio } from '../../store/NuvioContext';
import { exportWorkspaceJson, validateImportedWorkspace } from '../../utils/exportImport';
import {
  getNotificationPermissionStatus,
  playAlertChime,
  requestNotificationPermission,
  sendSystemNotification,
  type NotificationPermissionState,
} from '../../utils/notifications';
import { Button, Card, ConfirmDialog, InputField, SelectField, ToggleSwitch } from '../ui/Primitives';
import { UserAvatar } from '../ui/UserAvatar';

function compressImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsView() {
  const {
    state,
    updateSettings,
    importWorkspace,
    resetWorkspace,
    authUser,
    syncStatus,
    lastSyncedAt,
    login,
    register,
    logout,
    syncNow,
    pushToast,
  } = useNuvio();

  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionStatus()
  );

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast(isAr ? 'يرجى اختيار ملف صورة صالح' : 'Please choose a valid image file', 'error');
      return;
    }
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file);
      updateSettings({ userAvatar: dataUrl });
      pushToast(isAr ? 'تم تحديث الصورة الشخصية' : 'Profile photo updated', 'success');
    } catch {
      pushToast(isAr ? 'تعذر معالجة الصورة' : 'Could not process image', 'error');
    }
  };

  const handleRequestNotifications = async () => {
    const perm = await requestNotificationPermission();
    setNotifPerm(perm);
    if (perm === 'unsupported') {
      pushToast(isAr ? 'المتصفح لا يدعم الإشعارات' : 'Browser notifications not supported', 'warning');
      return;
    }
    pushToast(
      perm === 'granted'
        ? isAr ? 'تم تفعيل إشعارات المتصفح' : 'Browser notifications enabled'
        : isAr ? 'تم رفض إذن الإشعارات (التنبيهات الداخلية والصوت يعملان)' : 'Permission denied (in-app alerts & sound stay active)',
      perm === 'granted' ? 'success' : 'warning'
    );
  };

  const handleTestNotification = async () => {
    let perm = getNotificationPermissionStatus();
    if (perm === 'default') {
      perm = await requestNotificationPermission();
      setNotifPerm(perm);
    }
    if (state.settings.notifications.sound !== false) {
      playAlertChime('focus');
    }
    const msg = isAr ? 'تجربة إشعارات Nuvio — النظام يعمل بنجاح' : 'Nuvio test alert — notifications working';
    pushToast(msg, 'success');
    const sent = sendSystemNotification('Nuvio', msg, `test_${Date.now()}`);
    if (!sent && perm !== 'granted') {
      pushToast(
        isAr
          ? 'تم تشغيل التنبيه الداخلي والصوت (إذن المتصفح غير مفعّل)'
          : 'Played in-app alert & chime (browser permission not granted)',
        'info'
      );
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = validateImportedWorkspace(parsed);
      if (!result.valid || !result.data) {
        pushToast(result.error || (isAr ? 'ملف النسخة الاحتياطية غير صالح' : 'Invalid backup file'), 'error');
        return;
      }
      importWorkspace(result.data);
      pushToast(isAr ? 'تم استيراد البيانات بنجاح' : 'Data imported successfully', 'success');
    } catch {
      pushToast(isAr ? 'تعذر قراءة ملف JSON' : 'Failed to parse JSON file', 'error');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    const res =
      authMode === 'login'
        ? await login(authEmail, authPassword)
        : await register(authName, authEmail, authPassword);
    setAuthLoading(false);
    if (!res.ok) {
      setAuthError(res.error || (isAr ? 'تعذرت المصادقة' : 'Authentication failed'));
      return;
    }
    setAuthPassword('');
    pushToast(isAr ? 'تم تسجيل الدخول ومزامنة المساحة' : 'Signed in and synced', 'success');
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto w-full">
      <div className="text-center">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
          {isAr ? 'الإعدادات والملف الشخصي' : 'Settings & Profile'}
        </h2>
      </div>

      {/* Profile Avatar + 3D Nameplate Identity + Appearance */}
      <Card className="space-y-5">
        <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] border-b border-[#e5e7eb] dark:border-[#262626] pb-2.5">
          {isAr ? 'الهوية الشخصية والمظهر' : 'Profile Identity & Appearance'}
        </h3>

        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-4 border-b border-[#e5e7eb] dark:border-[#262626]">
          <div className="relative w-fit shrink-0">
            <UserAvatar
              src={state.settings.userAvatar}
              name={state.settings.userName || authUser?.name}
              size="xl"
            />
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label={isAr ? 'تغيير الصورة' : 'Change photo'}
              className="absolute bottom-0 end-0 w-7 h-7 rounded-full bg-[#dc2626] dark:bg-[#ef4444] text-white flex items-center justify-center shadow-md hover:scale-105 transition-transform cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 space-y-2">
            <p className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5]">
              {isAr ? 'الصورة الشخصية' : 'Profile Photo'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => avatarInputRef.current?.click()}>
                <Upload className="w-3.5 h-3.5" />
                <span>{state.settings.userAvatar ? (isAr ? 'تغيير الصورة' : 'Change Photo') : isAr ? 'رفع صورة' : 'Upload Photo'}</span>
              </Button>
              {state.settings.userAvatar && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    updateSettings({ userAvatar: '' });
                    pushToast(isAr ? 'تمت إزالة الصورة' : 'Photo removed', 'info');
                  }}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إزالة الصورة' : 'Remove'}</span>
                </Button>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <InputField
            label={isAr ? 'الاسم (يظهر في 3D)' : 'Display Name (3D)'}
            placeholder={isAr ? 'مثال: محمد' : 'e.g., Mohammed'}
            value={state.settings.userName}
            onChange={(e) => updateSettings({ userName: e.target.value })}
          />
          <SelectField
            label={isAr ? 'المظهر' : 'Theme'}
            value={state.settings.theme}
            onChange={(e) => updateSettings({ theme: e.target.value as 'dark' | 'light' })}
          >
            <option value="dark">{isAr ? 'الوضع الداكن' : 'Dark Mode'}</option>
            <option value="light">{isAr ? 'الوضع الفاتح' : 'Light Mode'}</option>
          </SelectField>
          <SelectField
            label={isAr ? 'اللغة والاتجاه' : 'Language'}
            value={state.settings.language}
            onChange={(e) => updateSettings({ language: e.target.value as 'ar' | 'en' })}
          >
            <option value="ar">العربية (RTL)</option>
            <option value="en">English (LTR)</option>
          </SelectField>
        </div>
      </Card>

      {/* Focus Durations */}
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] border-b border-[#e5e7eb] dark:border-[#262626] pb-2.5">
          {isAr ? 'إعدادات مؤقت التركيز (بالدقائق)' : 'Focus Timer Durations (Minutes)'}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <InputField
            type="number"
            min={1}
            max={180}
            label={isAr ? 'جلسة التركيز (بومودورو)' : 'Pomodoro'}
            value={state.settings.focusDurations.pomodoro}
            onChange={(e) =>
              updateSettings({
                focusDurations: {
                  ...state.settings.focusDurations,
                  pomodoro: Math.max(1, Math.min(180, Number(e.target.value) || 25)),
                },
              })
            }
          />
          <InputField
            type="number"
            min={1}
            max={60}
            label={isAr ? 'استراحة قصيرة' : 'Short Break'}
            value={state.settings.focusDurations.short_break}
            onChange={(e) =>
              updateSettings({
                focusDurations: {
                  ...state.settings.focusDurations,
                  short_break: Math.max(1, Math.min(60, Number(e.target.value) || 5)),
                },
              })
            }
          />
          <InputField
            type="number"
            min={1}
            max={90}
            label={isAr ? 'استراحة طويلة' : 'Long Break'}
            value={state.settings.focusDurations.long_break}
            onChange={(e) =>
              updateSettings({
                focusDurations: {
                  ...state.settings.focusDurations,
                  long_break: Math.max(1, Math.min(90, Number(e.target.value) || 15)),
                },
              })
            }
          />
        </div>
      </Card>

      {/* Notifications with permission badge, test trigger, and custom toggles */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] dark:border-[#262626] pb-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5]">
              {isAr ? 'الإشعارات والتنبيهات' : 'Notifications'}
            </h3>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                notifPerm === 'granted'
                  ? 'bg-[#10b981]/10 border-[#10b981]/25 text-[#10b981]'
                  : notifPerm === 'denied'
                    ? 'bg-[#ef4444]/10 border-[#ef4444]/25 text-[#dc2626] dark:text-[#ef4444]'
                    : 'bg-[#f3f4f6] dark:bg-[#1a1a1a] border-[#e5e7eb] dark:border-[#262626] text-[#6b7280] dark:text-[#a3a3a3]'
              }`}
            >
              {notifPerm === 'granted'
                ? isAr ? 'مفعّلة' : 'Allowed'
                : notifPerm === 'denied'
                  ? isAr ? 'مرفوضة من المتصفح' : 'Blocked'
                  : notifPerm === 'unsupported'
                    ? isAr ? 'داخلي فقط' : 'In-App Only'
                    : isAr ? 'تحتاج إذن' : 'Not Allowed'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
              <Button variant="secondary" size="sm" onClick={handleRequestNotifications}>
                <Bell className="w-3.5 h-3.5 text-[#dc2626] dark:text-[#ef4444]" />
                <span>{isAr ? 'تفعيل الإشعارات' : 'Allow'}</span>
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={handleTestNotification}>
              <Volume2 className="w-3.5 h-3.5 text-[#10b981]" />
              <span>{isAr ? 'اختبار التنبيه' : 'Test Alert'}</span>
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              { key: 'timer', ar: 'تنبيه اكتمال مؤقت التركيز', en: 'Focus timer completion' },
              { key: 'tasks', ar: 'تذكيرات المهام المجدولة', en: 'Scheduled task reminders' },
              { key: 'habits', ar: 'تذكيرات العادات اليومية', en: 'Habit reminders' },
              { key: 'prayer', ar: 'تنبيهات مواقيت الصلاة', en: 'Prayer time alerts' },
              { key: 'water', ar: 'تذكير شرب المياه كل ساعة', en: 'Hourly water reminders' },
              { key: 'sound', ar: 'نغمة التنبيه الصوتية', en: 'Alert chime sound' },
            ] as const
          ).map((item) => {
            const currentVal =
              item.key === 'prayer' || item.key === 'sound'
                ? state.settings.notifications[item.key] !== false
                : Boolean(state.settings.notifications[item.key]);
            return (
              <ToggleSwitch
                key={item.key}
                checked={currentVal}
                onChange={(checked) =>
                  updateSettings({
                    notifications: {
                      ...state.settings.notifications,
                      [item.key]: checked,
                    },
                  })
                }
                label={isAr ? item.ar : item.en}
              />
            );
          })}
        </div>
      </Card>

      {/* Account & Cloud Sync */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#e5e7eb] dark:border-[#262626] pb-2.5">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#dc2626] dark:text-[#ef4444]" />
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5]">
              {isAr ? 'الحساب والمزامنة السحابية' : 'Account & Cloud Sync'}
            </h3>
          </div>
          {authUser && (
            <span className="text-xs text-[#6b7280] dark:text-[#a3a3a3] font-mono-tabular">
              {syncStatus === 'syncing'
                ? isAr ? 'جاري المزامنة...' : 'Syncing...'
                : lastSyncedAt
                  ? `${isAr ? 'آخر مزامنة:' : 'Synced:'} ${new Date(lastSyncedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                  : isAr ? 'متصل' : 'Connected'}
            </span>
          )}
        </div>

        {authUser ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-semibold text-[#111827] dark:text-[#f5f5f5]">{authUser.name}</p>
              <p className="text-xs text-[#6b7280] dark:text-[#a3a3a3]">{authUser.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={syncNow}>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isAr ? 'مزامنة الآن' : 'Sync Now'}</span>
              </Button>
              <Button variant="ghost" size="sm" onClick={logout}>
                <LogOut className="w-3.5 h-3.5" />
                <span>{isAr ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  authMode === 'login'
                    ? 'bg-[#dc2626]/12 dark:bg-[#ef4444]/15 text-[#dc2626] dark:text-[#ef4444]'
                    : 'text-[#6b7280] dark:text-[#a3a3a3]'
                }`}
              >
                {isAr ? 'تسجيل الدخول' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                  authMode === 'register'
                    ? 'bg-[#dc2626]/12 dark:bg-[#ef4444]/15 text-[#dc2626] dark:text-[#ef4444]'
                    : 'text-[#6b7280] dark:text-[#a3a3a3]'
                }`}
              >
                {isAr ? 'إنشاء حساب' : 'Create Account'}
              </button>
            </div>

            {authError && (
              <div className="p-2.5 rounded-lg bg-[#ef4444]/10 border border-[#ef4444]/25 text-xs text-[#dc2626] dark:text-[#ef4444]">
                {authError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {authMode === 'register' && (
                <InputField
                  label={isAr ? 'الاسم' : 'Name'}
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  required
                />
              )}
              <InputField
                type="email"
                label={isAr ? 'البريد الإلكتروني' : 'Email'}
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                required
              />
              <InputField
                type="password"
                label={isAr ? 'كلمة المرور' : 'Password'}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" variant="primary" size="sm" disabled={authLoading}>
              {authLoading
                ? isAr ? 'جاري التنفيذ...' : 'Processing...'
                : authMode === 'login'
                  ? isAr ? 'دخول ومزامنة' : 'Sign In & Sync'
                  : isAr ? 'إنشاء حساب ومزامنة' : 'Register & Sync'}
            </Button>
          </form>
        )}
      </Card>

      {/* Data Management */}
      <Card className="space-y-4">
        <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f5f5f5] border-b border-[#e5e7eb] dark:border-[#262626] pb-2.5">
          {isAr ? 'إدارة البيانات والنسخ الاحتياطي' : 'Data Management'}
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => exportWorkspaceJson(state)}>
            <Download className="w-4 h-4" />
            <span>{isAr ? 'تصدير البيانات (JSON)' : 'Export Backup (JSON)'}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
            <Upload className="w-4 h-4" />
            <span>{isAr ? 'استيراد نسخة احتياطية' : 'Import Backup'}</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <Button variant="danger" size="sm" onClick={() => setClearOpen(true)}>
            <Trash2 className="w-4 h-4" />
            <span>{isAr ? 'مسح جميع البيانات' : 'Clear All Data'}</span>
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={clearOpen}
        title={isAr ? 'مسح جميع بيانات التطبيق' : 'Clear All Application Data'}
        message={
          isAr
            ? 'سيؤدي هذا إلى حذف جميع المهام والعادات والملاحظات وسجلات النوم والمياه وإعادة ضبط التطبيق. هل أنت متأكد؟'
            : 'This will permanently erase all tasks, habits, notes, sleep, and water logs. Are you sure?'
        }
        confirmLabel={isAr ? 'مسح الكل' : 'Clear Everything'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        onCancel={() => setClearOpen(false)}
        onConfirm={() => {
          resetWorkspace();
          setClearOpen(false);
          pushToast(isAr ? 'تمت إعادة ضبط التطبيق' : 'Application data cleared', 'info');
        }}
      />
    </div>
  );
}
