import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Edit3,
  Play,
  Plus,
  RotateCcw,
  Search,
  Timer,
  Trash2,
} from 'lucide-react';
import { PRIORITY_LABELS, STATUS_LABELS } from '../../i18n/translations';
import { useNuvio } from '../../store/NuvioContext';
import type { Task, TaskPriority } from '../../types/nuvio';
import { formatDuration, formatReadableDate, getEffectiveTaskStatus, getTodayKey } from '../../utils/dates';
import { NUVIO_EASE } from '../ui/MotionPrimitives';
import { Button, Card, ConfirmDialog, EmptyState, Modal, SelectField } from '../ui/Primitives';
import { TaskEditorModal } from './TaskEditorModal';

type TaskFilter = 'all' | 'today' | 'upcoming' | 'pending' | 'in_progress' | 'completed' | 'overdue';
type TaskSort = 'dueDate' | 'priority' | 'newest' | 'title';
type TaskGroup = 'none' | 'status' | 'priority' | 'category';

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function TasksView() {
  const {
    state,
    toggleCompleteTask,
    updateTask,
    deleteTask,
    duplicateTask,
    setLinkedFocusTask,
    startFocus,
    setActiveSection,
    pushToast,
  } = useNuvio();

  const lang = state.settings.language;
  const isAr = lang === 'ar';
  const today = getTodayKey();

  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sortBy, setSortBy] = useState<TaskSort>('dueDate');
  const [groupBy, setGroupBy] = useState<TaskGroup>('none');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = state.tasks.filter((task) => {
      const effectiveStatus = getEffectiveTaskStatus(task, today);
      if (filter === 'today' && task.dueDate !== today && task.startDate !== today) return false;
      if (filter === 'upcoming' && (!task.dueDate || task.dueDate <= today || effectiveStatus === 'completed')) return false;
      if (filter === 'pending' && effectiveStatus !== 'pending') return false;
      if (filter === 'in_progress' && effectiveStatus !== 'in_progress') return false;
      if (filter === 'completed' && effectiveStatus !== 'completed') return false;
      if (filter === 'overdue' && effectiveStatus !== 'overdue') return false;

      if (q) {
        const hay = `${task.title} ${task.description} ${task.category} ${task.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'priority') return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
    });

    return list;
  }, [state.tasks, filter, search, sortBy, today]);

  const grouped = useMemo(() => {
    if (groupBy === 'none') {
      return [{ label: '', items: filteredTasks }];
    }
    const map = new Map<string, Task[]>();
    for (const t of filteredTasks) {
      let key = '';
      if (groupBy === 'status') {
        key = STATUS_LABELS[lang][getEffectiveTaskStatus(t, today)];
      } else if (groupBy === 'priority') {
        key = PRIORITY_LABELS[lang][t.priority];
      } else {
        key = t.category || (isAr ? 'عام' : 'General');
      }
      const arr = map.get(key) || [];
      arr.push(t);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
  }, [filteredTasks, groupBy, lang, today, isAr]);

  const filterButtons: Array<{ id: TaskFilter; label: string }> = [
    { id: 'all', label: isAr ? 'الكل' : 'All' },
    { id: 'today', label: isAr ? 'اليوم' : 'Today' },
    { id: 'upcoming', label: isAr ? 'القادمة' : 'Upcoming' },
    { id: 'pending', label: isAr ? 'قيد الانتظار' : 'Pending' },
    { id: 'in_progress', label: isAr ? 'قيد التنفيذ' : 'In Progress' },
    { id: 'completed', label: isAr ? 'المكتملة' : 'Completed' },
    { id: 'overdue', label: isAr ? 'المتأخرة' : 'Overdue' },
  ];

  const priorityTone = (p: TaskPriority) => {
    if (p === 'urgent') return 'text-[#dc2626] dark:text-[#ef4444] font-semibold';
    if (p === 'high') return 'text-[#f59e0b] font-semibold';
    if (p === 'medium') return 'text-[#3b82f6]';
    return 'text-[#6b7280] dark:text-[#737373]';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
            {isAr ? 'إدارة المهام' : 'Task Management'}
          </h2>
          <p className="text-xs text-[#6b7280] dark:text-[#a3a3a3] font-mono-tabular">
            {isAr
              ? `${filteredTasks.length} / ${state.tasks.length}`
              : `${filteredTasks.length} / ${state.tasks.length}`}
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setEditingTask(null);
            setEditorOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'إضافة مهمة' : 'Add Task'}</span>
        </Button>
      </div>

      {/* Crimson Filter Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-[#f9fafb] dark:bg-[#111111] border border-[#e5e7eb] dark:border-[#262626] rounded-[12px] overflow-x-auto">
        {filterButtons.map((btn) => {
          const active = filter === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`relative px-3.5 py-1.5 rounded-[9px] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'text-white'
                  : 'text-[#4b5563] dark:text-[#a3a3a3] hover:text-[#111827] dark:hover:text-[#f5f5f5]'
              }`}
            >
              {active && (
                <motion.div
                  layoutId="nuvioTaskFilter"
                  transition={{ duration: 0.2, ease: NUVIO_EASE }}
                  className="absolute inset-0 rounded-[9px] bg-gradient-to-br from-[#ef4444] to-[#dc2626] shadow-[0_2px_10px_rgba(220,38,38,0.28)] pointer-events-none"
                />
              )}
              <span className="relative z-10">{btn.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search, Sort, Group */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#6b7280] dark:text-[#737373] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'ابحث في المهام...' : 'Search tasks...'}
            className="w-full rounded-[10px] bg-white dark:bg-[#141414] border border-[#e5e7eb] dark:border-[#262626] ps-9 pe-3 py-2 text-sm text-[#111827] dark:text-[#f5f5f5] placeholder:text-[#6b7280] dark:placeholder:text-[#737373] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444] transition-colors"
          />
        </div>
        <div className="md:col-span-3">
          <SelectField value={sortBy} onChange={(e) => setSortBy(e.target.value as TaskSort)}>
            <option value="dueDate">{isAr ? 'الترتيب: تاريخ الاستحقاق' : 'Sort: Due Date'}</option>
            <option value="priority">{isAr ? 'الترتيب: الأولوية' : 'Sort: Priority'}</option>
            <option value="newest">{isAr ? 'الترتيب: الأحدث' : 'Sort: Newest'}</option>
            <option value="title">{isAr ? 'الترتيب: الأبجدية' : 'Sort: Title'}</option>
          </SelectField>
        </div>
        <div className="md:col-span-3">
          <SelectField value={groupBy} onChange={(e) => setGroupBy(e.target.value as TaskGroup)}>
            <option value="none">{isAr ? 'التجميع: بدون' : 'Group: None'}</option>
            <option value="status">{isAr ? 'التجميع: الحالة' : 'Group: Status'}</option>
            <option value="priority">{isAr ? 'التجميع: الأولوية' : 'Group: Priority'}</option>
            <option value="category">{isAr ? 'التجميع: التصنيف' : 'Group: Category'}</option>
          </SelectField>
        </div>
      </div>

      {/* Tasks List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-5 h-5" />}
          title={isAr ? 'لا توجد مهام مطابقة' : 'No matching tasks'}
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingTask(null);
                setEditorOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'مهمة جديدة' : 'New Task'}</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <div key={group.label || 'all'} className="space-y-2">
              {group.label && (
                <h3 className="text-xs font-bold text-[#4b5563] dark:text-[#a3a3a3] px-1">
                  {group.label} · <span className="font-mono-tabular">{group.items.length}</span>
                </h3>
              )}
              <Card className="p-0 overflow-hidden divide-y divide-[#e5e7eb] dark:divide-[#262626]">
                {group.items.map((task) => {
                  const effective = getEffectiveTaskStatus(task, today);
                  const isDone = effective === 'completed';
                  const isActive = effective === 'in_progress';
                  const isDueToday = task.dueDate === today && !isDone;
                  return (
                    <div
                      key={task.id}
                      className={`group flex items-start sm:items-center justify-between gap-3 px-5 py-4 transition-all ${
                        isActive
                          ? 'bg-[#dc2626]/[0.06] hover:bg-[#dc2626]/[0.1]'
                          : 'hover:bg-[#f9fafb] dark:hover:bg-[#1a1a1a]/70'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleCompleteTask(task.id)}
                          aria-label={isDone ? 'Restore task' : 'Complete task'}
                          className="mt-0.5 text-[#6b7280] dark:text-[#737373] hover:text-[#dc2626] dark:hover:text-[#ef4444] transition-colors cursor-pointer shrink-0"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-5 h-5 text-[#10b981]" />
                          ) : (
                            <Circle className={`w-5 h-5 ${isActive ? 'text-[#dc2626] dark:text-[#ef4444]' : ''}`} />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => setDetailTask(task)}
                            className={`text-[15px] font-semibold text-start hover:text-[#dc2626] dark:hover:text-[#ef4444] transition-colors cursor-pointer block truncate w-full ${
                              isDone
                                ? 'line-through text-[#6b7280] dark:text-[#737373]'
                                : 'text-[#111827] dark:text-[#f5f5f5]'
                            }`}
                          >
                            {task.title}
                          </button>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6b7280] dark:text-[#737373] mt-1">
                            <span>{task.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className={priorityTone(task.priority)}>{PRIORITY_LABELS[lang][task.priority]}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                effective === 'overdue'
                                  ? 'text-[#dc2626] dark:text-[#ef4444] font-semibold'
                                  : isActive
                                    ? 'text-[#dc2626] dark:text-[#ef4444] font-semibold'
                                    : ''
                              }
                            >
                              {STATUS_LABELS[lang][effective]}
                            </span>
                            {task.dueDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-mono-tabular ${
                                    isDueToday ? 'text-[#dc2626] dark:text-[#ef4444] font-bold' : ''
                                  }`}
                                >
                                  {formatReadableDate(task.dueDate, lang)}
                                  {task.startTime ? ` ${task.startTime}` : ''}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{formatDuration(task.estimatedDuration, lang)}</span>
                            {!isDone && task.startTime && task.autoStartFocus !== false && (
                              <span
                                title={isAr ? 'تشغيل مؤقت التركيز تلقائياً' : 'Auto-starts Focus Timer'}
                                className="inline-flex items-center gap-1 text-[#dc2626] dark:text-[#ef4444] font-semibold"
                              >
                                <Timer className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => {
                              updateTask(task.id, { status: 'in_progress' }, isAr ? 'بدء التنفيذ والتركيز' : 'Started focus');
                              setLinkedFocusTask(task.id);
                              startFocus('pomodoro', task.estimatedDuration || undefined);
                              setActiveSection('focus');
                            }}
                            title={isAr ? 'بدء جلسة تركيز' : 'Start Focus'}
                            className="p-2 rounded-[8px] text-[#6b7280] dark:text-[#a3a3a3] hover:text-[#dc2626] dark:hover:text-[#ef4444] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] cursor-pointer transition-colors"
                          >
                            <Play className="w-4 h-4" />
                          </button>
                        )}
                        {isDone && (
                          <button
                            type="button"
                            onClick={() => toggleCompleteTask(task.id)}
                            title={isAr ? 'استعادة المهمة' : 'Restore'}
                            className="p-2 rounded-[8px] text-[#6b7280] dark:text-[#a3a3a3] hover:text-[#f59e0b] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] cursor-pointer transition-colors"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(task);
                            setEditorOpen(true);
                          }}
                          title={isAr ? 'تعديل' : 'Edit'}
                          className="p-2 rounded-[8px] text-[#6b7280] dark:text-[#a3a3a3] hover:text-[#111827] dark:hover:text-[#f5f5f5] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] cursor-pointer transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            duplicateTask(task.id);
                            pushToast(isAr ? 'تم نسخ المهمة' : 'Task duplicated', 'info');
                          }}
                          title={isAr ? 'نسخ' : 'Duplicate'}
                          className="p-2 rounded-[8px] text-[#6b7280] dark:text-[#a3a3a3] hover:text-[#111827] dark:hover:text-[#f5f5f5] hover:bg-[#f3f4f6] dark:hover:bg-[#1f1f1f] cursor-pointer transition-colors"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(task)}
                          title={isAr ? 'حذف' : 'Delete'}
                          className="p-2 rounded-[8px] text-[#6b7280] dark:text-[#a3a3a3] hover:text-[#dc2626] dark:hover:text-[#ef4444] hover:bg-[#dc2626]/10 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </Card>
            </div>
          ))}
        </div>
      )}

      <TaskEditorModal open={editorOpen} onClose={() => setEditorOpen(false)} editingTask={editingTask} />

      <Modal
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        title={detailTask?.title || ''}
        maxWidth="max-w-lg"
      >
        {detailTask && (
          <div className="space-y-4 text-sm">
            {detailTask.description && (
              <p className="text-[#4b5563] dark:text-[#a3a3a3] leading-relaxed whitespace-pre-wrap">
                {detailTask.description}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3 text-xs border-y border-[#e5e7eb] dark:border-[#262626] py-3">
              <div>
                <span className="text-[#6b7280] dark:text-[#737373] block">{isAr ? 'الحالة' : 'Status'}</span>
                <span className="font-semibold text-[#111827] dark:text-[#f5f5f5]">
                  {STATUS_LABELS[lang][getEffectiveTaskStatus(detailTask, today)]}
                </span>
              </div>
              <div>
                <span className="text-[#6b7280] dark:text-[#737373] block">{isAr ? 'الأولوية' : 'Priority'}</span>
                <span className="font-semibold text-[#111827] dark:text-[#f5f5f5]">
                  {PRIORITY_LABELS[lang][detailTask.priority]}
                </span>
              </div>
              <div>
                <span className="text-[#6b7280] dark:text-[#737373] block">{isAr ? 'المدة المقدرة / الفعلية' : 'Est / Actual'}</span>
                <span className="font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                  {formatDuration(detailTask.estimatedDuration, lang)} / {formatDuration(detailTask.actualDuration, lang)}
                </span>
              </div>
              <div>
                <span className="text-[#6b7280] dark:text-[#737373] block">{isAr ? 'الاستحقاق' : 'Due Date'}</span>
                <span className="font-mono-tabular text-[#111827] dark:text-[#f5f5f5]">
                  {detailTask.dueDate || '—'} {detailTask.startTime}
                </span>
              </div>
            </div>

            {detailTask.history.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-[#4b5563] dark:text-[#a3a3a3] mb-2">
                  {isAr ? 'سجل التغييرات' : 'Task History'}
                </h4>
                <ul className="space-y-1.5 max-h-36 overflow-y-auto text-xs text-[#4b5563] dark:text-[#a3a3a3]">
                  {detailTask.history.map((h) => (
                    <li key={h.id} className="flex items-center justify-between gap-2">
                      <span>{h.action}</span>
                      <span className="font-mono-tabular text-[#6b7280] dark:text-[#737373]">
                        {new Date(h.timestamp).toLocaleString(isAr ? 'ar-u-nu-latn' : 'en-US')}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={isAr ? 'حذف المهمة' : 'Delete Task'}
        message={
          isAr
            ? `هل تريد حذف "${deleteTarget?.title}" نهائياً؟`
            : `Are you sure you want to permanently delete "${deleteTarget?.title}"?`
        }
        confirmLabel={isAr ? 'حذف' : 'Delete'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteTask(deleteTarget.id);
            pushToast(isAr ? 'تم حذف المهمة' : 'Task deleted', 'info');
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
