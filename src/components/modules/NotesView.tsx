import React, { useEffect, useMemo, useState } from 'react';
import { NotebookPen, Plus, Search, Trash2 } from 'lucide-react';
import { useNuvio } from '../../store/NuvioContext';
import type { Note, NoteColor } from '../../types/nuvio';
import { Button, Card, ConfirmDialog, EmptyState, InputField } from '../ui/Primitives';

const COLOR_DOTS: Record<NoteColor, string> = {
  default: 'bg-[#dc2626] dark:bg-[#ef4444]',
  blue: 'bg-[#3b82f6]',
  green: 'bg-[#10b981]',
  amber: 'bg-[#f59e0b]',
  red: 'bg-[#ef4444]',
};

const COLOR_TOP_BARS: Record<NoteColor, string> = {
  default: 'bg-[#dc2626] dark:bg-[#ef4444]',
  blue: 'bg-[#3b82f6]',
  green: 'bg-[#10b981]',
  amber: 'bg-[#f59e0b]',
  red: 'bg-[#ef4444]',
};

export function NotesView() {
  const { state, createNote, updateNote, deleteNote, pushToast } = useNuvio();
  const lang = state.settings.language;
  const isAr = lang === 'ar';

  const [selectedId, setSelectedId] = useState<string | null>(() => state.notes[0]?.id || null);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);
  const [saveIndicator, setSaveIndicator] = useState('');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of state.notes) {
      for (const t of n.tags) set.add(t);
    }
    return Array.from(set);
  }, [state.notes]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.notes.filter((n) => {
      if (tagFilter && !n.tags.includes(tagFilter)) return false;
      if (q) {
        const hay = `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.notes, search, tagFilter]);

  const activeNote = useMemo(
    () => state.notes.find((n) => n.id === selectedId) || filteredNotes[0] || null,
    [state.notes, selectedId, filteredNotes]
  );

  useEffect(() => {
    if (!selectedId && state.notes.length > 0) {
      setSelectedId(state.notes[0].id);
    }
  }, [selectedId, state.notes]);

  const handleNewNote = () => {
    const note = createNote({
      title: isAr ? 'مذكرة جديدة' : 'Untitled Note',
      content: '',
      tags: [],
      color: 'default',
    });
    setSelectedId(note.id);
    setSaveIndicator(isAr ? 'تم الإنشاء' : 'Created');
  };

  const handleFieldChange = (patch: Partial<Note>) => {
    if (!activeNote) return;
    updateNote(activeNote.id, patch);
    setSaveIndicator(isAr ? 'تم الحفظ تلقائياً' : 'Autosaved');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#f5f5f5]">
          {isAr ? 'الملاحظات الشخصية' : 'Personal Notes'}
        </h2>
        <Button variant="primary" onClick={handleNewNote}>
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'مذكرة جديدة' : 'New Note'}</span>
        </Button>
      </div>

      {state.notes.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="w-5 h-5" />}
          title={isAr ? 'لا توجد ملاحظات بعد' : 'No notes yet'}
          action={
            <Button variant="primary" size="sm" onClick={handleNewNote}>
              {isAr ? 'إنشاء أول مذكرة' : 'Create First Note'}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Sidebar list */}
          <Card className="lg:col-span-4 space-y-3 p-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6b7280] dark:text-[#737373] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? 'بحث في الملاحظات...' : 'Search notes...'}
                className="w-full rounded-[10px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] ps-9 pe-3 py-2 text-xs text-[#111827] dark:text-[#f5f5f5] placeholder:text-[#6b7280] dark:placeholder:text-[#737373] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444] transition-colors"
              />
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] px-1">
                <button
                  type="button"
                  onClick={() => setTagFilter('')}
                  className={`cursor-pointer transition-colors ${
                    tagFilter === ''
                      ? 'text-[#dc2626] dark:text-[#ef4444] font-semibold'
                      : 'text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5]'
                  }`}
                >
                  {isAr ? 'الكل' : 'All'}
                </button>
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter(tag)}
                    className={`cursor-pointer transition-colors ${
                      tagFilter === tag
                        ? 'text-[#dc2626] dark:text-[#ef4444] font-semibold'
                        : 'text-[#6b7280] dark:text-[#737373] hover:text-[#111827] dark:hover:text-[#f5f5f5]'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5 max-h-[430px] overflow-y-auto">
              {filteredNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedId(n.id)}
                  className={`relative w-full text-start pt-3 pb-2.5 px-3 rounded-[12px] border overflow-hidden transition-colors cursor-pointer ${
                    activeNote?.id === n.id
                      ? 'bg-[#dc2626]/[0.08] dark:bg-[#ef4444]/[0.1] border-[#dc2626]/35 dark:border-[#ef4444]/40'
                      : 'bg-[#f9fafb] dark:bg-[#1a1a1a]/40 border-[#e5e7eb] dark:border-[#262626] hover:border-[#dc2626]/25 dark:hover:border-[#ef4444]/25'
                  }`}
                >
                  <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${COLOR_TOP_BARS[n.color]}`} />
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[#111827] dark:text-[#f5f5f5] truncate">
                      {n.title || (isAr ? 'بدون عنوان' : 'Untitled')}
                    </span>
                  </div>
                  <p className="text-xs text-[#6b7280] dark:text-[#a3a3a3] truncate mt-0.5">
                    {n.content || (isAr ? 'مذكرة فارغة...' : 'Empty note...')}
                  </p>
                </button>
              ))}
            </div>
          </Card>

          {/* Active Note Editor with Top 4px Color Accent Bar */}
          <Card elevated className="lg:col-span-8 relative overflow-hidden space-y-4">
            {activeNote ? (
              <>
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-1 ${COLOR_TOP_BARS[activeNote.color]}`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e5e7eb] dark:border-[#262626]">
                  <div className="flex items-center gap-2">
                    {(['default', 'blue', 'green', 'amber', 'red'] as NoteColor[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleFieldChange({ color: c })}
                        aria-label={`Color ${c}`}
                        className={`w-5 h-5 rounded-md ${COLOR_DOTS[c]} cursor-pointer transition-opacity ${
                          activeNote.color === c
                            ? 'ring-2 ring-offset-2 ring-[#dc2626] dark:ring-[#ef4444] dark:ring-offset-[#141414]'
                            : 'opacity-55 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    {saveIndicator && (
                      <span className="text-[11px] text-[#10b981] font-medium">
                        {saveIndicator}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(activeNote)}
                      className="p-1.5 rounded-lg text-[#6b7280] dark:text-[#737373] hover:text-[#ef4444] cursor-pointer transition-colors"
                      title={isAr ? 'حذف المذكرة' : 'Delete note'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) => handleFieldChange({ title: e.target.value })}
                  placeholder={isAr ? 'عنوان المذكرة...' : 'Note title...'}
                  className="w-full bg-transparent text-lg font-bold text-[#111827] dark:text-[#f5f5f5] focus:outline-none"
                />

                <InputField
                  label={isAr ? 'الوسوم (مفصولة بفاصلة)' : 'Tags (comma-separated)'}
                  value={activeNote.tags.join(', ')}
                  onChange={(e) =>
                    handleFieldChange({
                      tags: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                />

                <textarea
                  rows={12}
                  dir="auto"
                  value={activeNote.content}
                  onChange={(e) => handleFieldChange({ content: e.target.value })}
                  placeholder={isAr ? 'ابدأ الكتابة هنا...' : 'Start writing here...'}
                  className="w-full rounded-[12px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] p-4 text-sm leading-7 text-[#111827] dark:text-[#f5f5f5] placeholder:text-[#6b7280] dark:placeholder:text-[#737373] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444] transition-colors"
                />
              </>
            ) : (
              <p className="text-sm text-[#6b7280] dark:text-[#737373] text-center py-12">
                {isAr ? 'اختر مذكرة لعرضها أو تعديلها.' : 'Select a note to view or edit.'}
              </p>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={isAr ? 'حذف المذكرة' : 'Delete Note'}
        message={isAr ? `هل تريد حذف مذكرة "${deleteTarget?.title}"؟` : `Delete note "${deleteTarget?.title}"?`}
        confirmLabel={isAr ? 'حذف' : 'Delete'}
        cancelLabel={isAr ? 'إلغاء' : 'Cancel'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteNote(deleteTarget.id);
            pushToast(isAr ? 'تم حذف المذكرة' : 'Note deleted', 'info');
            setDeleteTarget(null);
            setSelectedId(null);
          }
        }}
      />
    </div>
  );
}
