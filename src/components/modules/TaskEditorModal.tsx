import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { useNuvio } from '../../store/NuvioContext';
import type { Task, TaskPriority, TaskRecurrence, TaskStatus } from '../../types/nuvio';
import { getTodayKey } from '../../utils/dates';
import { Button, InputField, Modal, SelectField } from '../ui/Primitives';

interface TaskEditorModalProps {
  open: boolean;
  onClose: () => void;
  editingTask?: Task | null;
  defaultDate?: string;
}

export function TaskEditorModal({ open, onClose, editingTask, defaultDate }: TaskEditorModalProps) {
  const { state, createTask, updateTask, pushToast } = useNuvio();
  const isAr = state.settings.language === 'ar';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(isAr ? 'عام' : 'General');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [startDate, setStartDate] = useState(getTodayKey());
  const [dueDate, setDueDate] = useState(getTodayKey());
  const [startTime, setStartTime] = useState('');
  const [estimatedDuration, setEstimatedDuration] = useState(30);
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [reminder, setReminder] = useState(false);
  const [reminderTime, setReminderTime] = useState('09:00');
  const [autoStartFocus, setAutoStartFocus] = useState(false);
  const [tagsText, setTagsText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setCategory(editingTask.category);
      setPriority(editingTask.priority);
      setStatus(editingTask.status === 'overdue' ? 'pending' : editingTask.status);
      setStartDate(editingTask.startDate || getTodayKey());
      setDueDate(editingTask.dueDate || getTodayKey());
      setStartTime(editingTask.startTime || '');
      setEstimatedDuration(editingTask.estimatedDuration || 30);
      setRecurrence(editingTask.recurrence || 'none');
      setReminder(Boolean(editingTask.reminder));
      setReminderTime(editingTask.reminderTime || '09:00');
      setAutoStartFocus(
        editingTask.autoStartFocus !== undefined
          ? editingTask.autoStartFocus
          : Boolean(editingTask.startTime)
      );
      setTagsText(editingTask.tags.join(', '));
    } else {
      const targetDate = defaultDate || getTodayKey();
      setTitle('');
      setDescription('');
      setCategory(isAr ? 'عام' : 'General');
      setPriority('medium');
      setStatus('pending');
      setStartDate(targetDate);
      setDueDate(targetDate);
      setStartTime('');
      setEstimatedDuration(25);
      setRecurrence('none');
      setReminder(false);
      setReminderTime('09:00');
      setAutoStartFocus(false);
      setTagsText('');
    }
  }, [open, editingTask, defaultDate, isAr]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError(isAr ? 'يرجى إدخال عنوان المهمة.' : 'Please enter a task title.');
      return;
    }
    if (estimatedDuration < 1 || estimatedDuration > 1440) {
      setError(isAr ? 'المدة المقدرة يجب أن تكون بين 1 و 1440 دقيقة.' : 'Duration must be between 1 and 1440 minutes.');
      return;
    }
    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Partial<Task> & { title: string } = {
      title: cleanTitle,
      description: description.trim(),
      category: category.trim() || (isAr ? 'عام' : 'General'),
      priority,
      status,
      startDate,
      dueDate,
      startTime,
      estimatedDuration: Number(estimatedDuration),
      recurrence,
      reminder,
      reminderTime: reminder ? reminderTime : '',
      autoStartFocus: Boolean(startTime) && autoStartFocus,
      tags,
    };

    if (editingTask) {
      updateTask(editingTask.id, payload, isAr ? 'تم تعديل المهمة' : 'Task edited');
      pushToast(isAr ? 'تم تحديث المهمة بنجاح' : 'Task updated', 'success');
    } else {
      createTask(payload);
      pushToast(isAr ? 'تمت إضافة المهمة بنجاح' : 'Task created', 'success');
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTask ? (isAr ? 'تعديل المهمة' : 'Edit Task') : isAr ? 'مهمة جديدة' : 'New Task'}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-[10px] bg-[#dc2626]/10 border border-[#dc2626]/30 text-xs text-[#dc2626] dark:text-[#ef4444]">
            {error}
          </div>
        )}

        <InputField
          label={isAr ? 'عنوان المهمة *' : 'Task Title *'}
          placeholder={isAr ? 'مثال: مذاكرة الفيزياء - الفصل الثالث' : 'e.g., Study Physics Chapter 3'}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          autoFocus
        />

        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#4b5563] dark:text-[#a3a3a3]">
            {isAr ? 'الوصف' : 'Description'}
          </span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={isAr ? 'تفاصيل أو خطوات المهمة...' : 'Task details or steps...'}
            className="w-full rounded-[10px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] px-3 py-2 text-sm text-[#111827] dark:text-[#f5f5f5] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <InputField
            label={isAr ? 'التصنيف' : 'Category'}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <SelectField
            label={isAr ? 'الأولوية' : 'Priority'}
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
          >
            <option value="low">{isAr ? 'منخفضة' : 'Low'}</option>
            <option value="medium">{isAr ? 'متوسطة' : 'Medium'}</option>
            <option value="high">{isAr ? 'عالية' : 'High'}</option>
            <option value="urgent">{isAr ? 'عاجلة' : 'Urgent'}</option>
          </SelectField>
          <SelectField
            label={isAr ? 'الحالة' : 'Status'}
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
          >
            <option value="pending">{isAr ? 'قيد الانتظار' : 'Pending'}</option>
            <option value="in_progress">{isAr ? 'قيد التنفيذ' : 'In Progress'}</option>
            <option value="completed">{isAr ? 'مكتملة' : 'Completed'}</option>
          </SelectField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <InputField
            type="date"
            label={isAr ? 'تاريخ البداية' : 'Start Date'}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <InputField
            type="date"
            label={isAr ? 'تاريخ الاستحقاق' : 'Due Date'}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <InputField
            type="time"
            label={isAr ? 'وقت البدء' : 'Start Time'}
            value={startTime}
            onChange={(e) => {
              const val = e.target.value;
              setStartTime(val);
              if (val && !startTime) setAutoStartFocus(true);
              if (!val) setAutoStartFocus(false);
            }}
          />
        </div>

        {startTime && (
          <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[10px] bg-[#dc2626]/[0.06] dark:bg-[#ef4444]/[0.08] border border-[#dc2626]/20 dark:border-[#ef4444]/25 cursor-pointer">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#f5f5f5]">
              <Timer className="w-4 h-4 text-[#dc2626] dark:text-[#ef4444] shrink-0" />
              <span>
                {isAr
                  ? `تشغيل مؤقت التركيز تلقائياً الساعة ${startTime} (${estimatedDuration} د)`
                  : `Auto-start Focus Timer at ${startTime} (${estimatedDuration}m)`}
              </span>
            </span>
            <input
              type="checkbox"
              checked={autoStartFocus}
              onChange={(e) => setAutoStartFocus(e.target.checked)}
              className="w-4 h-4 rounded accent-[#dc2626] dark:accent-[#ef4444]"
            />
          </label>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <InputField
              type="number"
              min={1}
              max={1440}
              label={isAr ? 'المدة المقدرة (دقيقة)' : 'Estimated Duration (min)'}
              value={estimatedDuration}
              onChange={(e) => setEstimatedDuration(Number(e.target.value))}
            />
            <div className="flex flex-wrap gap-1.5">
              {[2, 15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setEstimatedDuration(m)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-mono-tabular border cursor-pointer transition-colors ${
                    estimatedDuration === m
                      ? 'bg-[#dc2626] dark:bg-[#ef4444] text-white border-transparent'
                      : 'bg-[#f9fafb] dark:bg-[#1a1a1a] border-[#e5e7eb] dark:border-[#262626] text-[#4b5563] dark:text-[#a3a3a3]'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>
          <SelectField
            label={isAr ? 'التكرار' : 'Recurrence'}
            value={recurrence}
            onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
          >
            <option value="none">{isAr ? 'بدون تكرار' : 'None'}</option>
            <option value="daily">{isAr ? 'يومي' : 'Daily'}</option>
            <option value="weekly">{isAr ? 'أسبوعي' : 'Weekly'}</option>
            <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
          </SelectField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <InputField
            label={isAr ? 'الوسوم (مفصولة بفاصلة)' : 'Tags (comma-separated)'}
            placeholder={isAr ? 'دراسة، مهم، مشروع' : 'study, project'}
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
          />
          <div className="flex items-center gap-3 pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#4b5563] dark:text-[#a3a3a3] cursor-pointer">
              <input
                type="checkbox"
                checked={reminder}
                onChange={(e) => setReminder(e.target.checked)}
                className="rounded border-[#e5e7eb] accent-[#dc2626] dark:accent-[#ef4444]"
              />
              <span>{isAr ? 'تذكير' : 'Reminder'}</span>
            </label>
            {reminder && (
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="rounded-[10px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] px-2.5 py-1.5 text-xs text-[#111827] dark:text-[#f5f5f5]"
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#e5e7eb] dark:border-[#262626]">
          <Button type="button" variant="secondary" onClick={onClose}>
            {isAr ? 'إلغاء' : 'Cancel'}
          </Button>
          <Button type="submit" variant="primary">
            {editingTask ? (isAr ? 'حفظ التعديلات' : 'Save Changes') : isAr ? 'إنشاء المهمة' : 'Create Task'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
