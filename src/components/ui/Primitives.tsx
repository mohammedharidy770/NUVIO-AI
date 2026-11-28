import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { NUVIO_EASE } from './MotionPrimitives';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'ai';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-[10px] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]/60 disabled:opacity-50 disabled:pointer-events-none cursor-pointer';

  const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-[34px]',
    md: 'px-4 py-2 text-sm min-h-[40px]',
    lg: 'px-5 py-2.5 text-sm min-h-[44px]',
  };

  const variants = {
    primary:
      'bg-gradient-to-br from-[#ef4444] to-[#dc2626] text-white hover:from-[#f87171] hover:to-[#b91c1c] shadow-[0_4px_14px_rgba(220,38,38,0.26)]',
    secondary:
      'bg-[#f3f4f6] text-[#374151] border border-[#e5e7eb] hover:bg-[#e5e7eb] hover:text-[#111827] dark:bg-[#1a1a1a] dark:text-[#a3a3a3] dark:border-[#262626] dark:hover:bg-[#1f1f1f] dark:hover:text-[#f5f5f5] dark:hover:border-[#404040]',
    ghost:
      'text-[#4b5563] hover:bg-[#e5e7eb]/70 hover:text-[#111827] dark:text-[#a3a3a3] dark:hover:bg-[#1f1f1f] dark:hover:text-[#f5f5f5]',
    danger:
      'bg-[#dc2626]/10 border border-[#dc2626] text-[#dc2626] hover:bg-[#dc2626] hover:text-white dark:text-[#ef4444] dark:border-[#ef4444] dark:hover:bg-[#ef4444] dark:hover:text-white',
    ai: 'bg-gradient-to-br from-[#ef4444] to-[#b91c1c] text-white hover:brightness-110 shadow-[0_4px_16px_rgba(220,38,38,0.26)]',
  };

  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
  elevated = false,
}: {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}) {
  return (
    <div
      className={`rounded-[16px] border transition-colors duration-200 p-5 ${
        elevated
          ? 'bg-white dark:bg-[#141414] border-[#e5e7eb] dark:border-[#262626] hover:border-[#d1d5db] dark:hover:border-[#f87171]/25'
          : 'bg-white dark:bg-[#141414]/95 border-[#e5e7eb] dark:border-[#262626] hover:border-[#d1d5db] dark:hover:border-[#404040]'
      } shadow-[0_1px_3px_rgba(17,24,39,0.05)] dark:shadow-[0_4px_12px_rgba(0,0,0,0.35)] ${className}`}
    >
      {children}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a0a0a]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: NUVIO_EASE }}
            className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-[16px] bg-white dark:bg-[#111111] border border-[#e5e7eb] dark:border-[#262626] p-5 shadow-2xl`}
          >
            <div className="flex items-center justify-between gap-4 pb-3 mb-4 border-b border-[#e5e7eb] dark:border-[#262626]">
              <h3 className="text-base font-bold text-[#111827] dark:text-[#f5f5f5]">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="p-1.5 rounded-[10px] bg-[#f3f4f6] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] text-[#4b5563] dark:text-[#a3a3a3] hover:bg-[#e5e7eb] dark:hover:bg-[#1f1f1f] hover:text-[#111827] dark:hover:text-[#f5f5f5] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-[#4b5563] dark:text-[#a3a3a3] leading-relaxed mb-5">{message}</p>
      <div className="flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-9 px-4 border border-dashed border-[#e5e7eb] dark:border-[#262626] rounded-[16px] bg-[#fafafa] dark:bg-[#111111]/70">
      <div className="w-10 h-10 rounded-[12px] bg-white dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] text-[#dc2626] dark:text-[#ef4444] flex items-center justify-center mb-2.5">
        {icon}
      </div>
      <p className="text-sm font-bold text-[#111827] dark:text-[#f5f5f5] mb-1">{title}</p>
      {description && (
        <p className="text-xs text-[#6b7280] dark:text-[#a3a3a3] max-w-sm mb-3.5 leading-relaxed">{description}</p>
      )}
      {action}
    </div>
  );
}

export function InputField({
  label,
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-semibold text-[#4b5563] dark:text-[#a3a3a3]">{label}</span>}
      <input
        className={`w-full rounded-[10px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] px-3 py-2 text-sm text-[#111827] dark:text-[#f5f5f5] placeholder:text-[#6b7280] dark:placeholder:text-[#737373] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444] focus:ring-2 focus:ring-[#ef4444]/15 transition-colors ${className}`}
        {...props}
      />
    </label>
  );
}

export function SelectField({
  label,
  children,
  className = '',
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block space-y-1.5">
      {label && <span className="block text-xs font-semibold text-[#4b5563] dark:text-[#a3a3a3]">{label}</span>}
      <select
        className={`w-full rounded-[10px] bg-[#f9fafb] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] px-3 py-2 text-sm text-[#111827] dark:text-[#f5f5f5] focus:outline-none focus:border-[#dc2626] dark:focus:border-[#ef4444] focus:ring-2 focus:ring-[#ef4444]/15 transition-colors ${className}`}
        {...props}
      >
        {children}
      </select>
    </label>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 p-3.5 rounded-[12px] border border-[#e5e7eb] dark:border-[#262626] bg-[#f9fafb] dark:bg-[#1a1a1a]/80 hover:border-[#d1d5db] dark:hover:border-[#404040] text-start transition-colors cursor-pointer"
    >
      <div className="min-w-0">
        <span className="block text-xs font-semibold text-[#111827] dark:text-[#f5f5f5]">{label}</span>
        {description && (
          <span className="block text-[11px] text-[#6b7280] dark:text-[#737373] mt-0.5 leading-relaxed">
            {description}
          </span>
        )}
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 ${
          checked
            ? 'bg-[#dc2626] dark:bg-[#ef4444] border-[#dc2626] dark:border-[#ef4444]'
            : 'bg-[#e5e7eb] dark:bg-[#1a1a1a] border-[#d1d5db] dark:border-[#262626]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full transition-transform duration-200 ${
            checked
              ? 'bg-white ltr:translate-x-5 rtl:-translate-x-5'
              : 'bg-[#6b7280] dark:bg-[#a3a3a3] ltr:translate-x-1 rtl:-translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}
