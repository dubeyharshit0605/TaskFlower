import { useEffect, useId, useRef } from 'react';
import { Loader2, X } from 'lucide-react';

const cx = (...c) => c.filter(Boolean).join(' ');
export { cx };

const VARIANTS = {
  primary: 'bg-brand text-bg hover:bg-brand-strong font-semibold',
  secondary: 'bg-surface-2 text-fg border border-line hover:border-muted/40',
  ghost: 'text-muted hover:text-fg hover:bg-surface-2',
  danger: 'bg-bad/15 text-bad hover:bg-bad/25',
};
const SIZES = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-4 text-sm', icon: 'h-8 w-8 justify-center' };

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...props }) {
  return (
    <button
      className={cx('inline-flex items-center gap-2 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
        VARIANTS[variant], SIZES[size], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, children, className }) {
  const id = useId();
  const child = typeof children === 'function' ? children(id) : children;
  return (
    <div className={cx('space-y-1.5', className)}>
      {label && <label htmlFor={id} className="block text-xs font-medium text-muted">{label}</label>}
      {child}
      {hint && <p className="text-xs text-muted/80">{hint}</p>}
    </div>
  );
}

export const Input = ({ className, ...p }) => <input className={cx('field', className)} {...p} />;
export const Textarea = ({ className, ...p }) => <textarea className={cx('field resize-y min-h-24', className)} {...p} />;

export function Select({ options, className, ...p }) {
  return (
    <select className={cx('field appearance-none pr-8 bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 20 20%27 fill=%27%239a9aa8%27%3E%3Cpath d=%27M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z%27/%3E%3C/svg%3E")] bg-[length:1.1rem] bg-[right_0.5rem_center] bg-no-repeat', className)} {...p}>
      {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('input,textarea,select')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx('relative card animate-pop w-full max-h-[92vh] flex flex-col rounded-b-none sm:rounded-xl shadow-2xl',
          wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h2 className="font-semibold">{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close"><X className="w-4 h-4" /></Button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-3 border-t flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel = 'Delete', onConfirm, onClose, loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </>}
    >
      <p className="text-sm text-muted">{message}</p>
    </Modal>
  );
}

export function Badge({ className, children }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', className)}>{children}</span>;
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="rounded-xl border border-dashed p-10 text-center">
      {Icon && <Icon className="w-8 h-8 mx-auto text-muted/60 mb-3" />}
      <p className="font-medium">{title}</p>
      {children && <p className="text-sm text-muted mt-1">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-lg bg-surface-2 border p-0.5">
      {options.map(({ value: v, label, icon: Icon }) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={cx('inline-flex items-center gap-1.5 rounded-md px-3 h-8 text-xs font-medium transition-colors',
            value === v ? 'bg-surface text-fg shadow' : 'text-muted hover:text-fg')}
          aria-pressed={value === v}
        >
          {Icon && <Icon className="w-3.5 h-3.5" />}{label}
        </button>
      ))}
    </div>
  );
}

export const Spinner = () => <Loader2 className="w-5 h-5 animate-spin text-muted" />;
export const FullPageSpinner = () => <div className="min-h-[50vh] grid place-items-center"><Spinner /></div>;

export function Logo({ className }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-bold tracking-tight', className)}>
      <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden>
        <g className="fill-brand"><circle cx="16" cy="9" r="6" /><circle cx="23" cy="16" r="6" /><circle cx="16" cy="23" r="6" /><circle cx="9" cy="16" r="6" /></g>
        <circle cx="16" cy="16" r="4" className="fill-pollen" />
      </svg>
      TaskFlower
    </span>
  );
}
