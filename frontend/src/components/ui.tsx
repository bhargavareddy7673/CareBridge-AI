import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, HelpCircle, Info, Loader2, ShieldAlert, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-[#0a1f3d] text-white hover:bg-[#12315c] border border-transparent shadow-xs',
    secondary: 'bg-teal-700 text-white hover:bg-teal-800 border border-transparent shadow-xs',
    outline: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50',
    danger: 'bg-rose-700 text-white hover:bg-rose-800 border border-transparent',
    ghost: 'bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-sm min-h-9',
    md: 'px-4 py-2 text-sm min-h-11',
    lg: 'px-5 py-2.5 text-base min-h-12',
  };
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('rounded-xl border border-slate-200 bg-white p-5 shadow-xs', className)} {...props}>
      {children}
    </div>
  );
}

export function Badge({
  tone = 'slate',
  className,
  children,
}: {
  tone?: 'slate' | 'teal' | 'navy' | 'amber' | 'rose' | 'emerald';
  className?: string;
  children: React.ReactNode;
}) {
  const tones = {
    slate: 'bg-slate-100 text-slate-800 border-slate-200',
    teal: 'bg-teal-50 text-teal-800 border-teal-200',
    navy: 'bg-[#0a1f3d]/10 text-[#0a1f3d] border-[#0a1f3d]/20',
    amber: 'bg-amber-50 text-amber-900 border-amber-200',
    rose: 'bg-rose-50 text-rose-800 border-rose-200',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Alert({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: 'bg-slate-50 border-slate-300 text-slate-800',
    warning: 'bg-amber-50 border-amber-300 text-amber-950',
    danger: 'bg-rose-50 border-rose-300 text-rose-950',
    success: 'bg-emerald-50 border-emerald-300 text-emerald-950',
  };
  const icons = {
    info: <Info className="h-4 w-4 shrink-0 text-teal-700" />,
    warning: <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />,
    danger: <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />,
    success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />,
  };
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-lg border p-3.5 text-sm', styles[tone], className)}
    >
      <span className="mt-0.5">{icons[tone]}</span>
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Loading CareBridge AI data...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-10 text-slate-600">
      <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <p className="text-base font-semibold text-slate-900">{title}</p>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * Accessible native <dialog> modal following Modern Web Guidance:
 * - Uses showModal() / close() without redundant role="dialog" or aria-modal
 * - Uses aria-labelledby pointing at an h1 dialog heading
 * - Locks scroll containment cleanly via CSS overscroll-behavior: contain
 */
export function ModalDialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(94vw,640px)] rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h1 id={titleId} className="text-lg font-semibold text-[#0a1f3d]">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="max-h-[75vh] overflow-y-auto p-5">{children}</div>
    </dialog>
  );
}

/**
 * Accessible toggletip ("?") for explaining unfamiliar healthcare or licensing terms
 * on click, tap, Enter/Space, with Escape and click-outside light-dismiss.
 */
export function HelpTip({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const wrapperRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [open]);

  return (
    <span ref={wrapperRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        aria-label={`Explain ${label}`}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-[#0a1f3d] cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-normal leading-relaxed text-slate-700 shadow-lg"
        >
          <span className="mb-1 block font-semibold text-[#0a1f3d]">{label}</span>
          <span>{text}</span>
        </span>
      )}
    </span>
  );
}

/**
 * Consistent 1-2 sentence page header telling ordinary users what the page does
 * and what action to take next.
 */
export function PageIntro({
  title,
  description,
  nextStep,
  badge,
  actions,
}: {
  title: string;
  description: string;
  nextStep?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div className="space-y-1.5 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-[#0a1f3d]">{title}</h1>
          {badge}
        </div>
        <p className="text-sm text-slate-600">{description}</p>
        {nextStep && (
          <p className="text-xs font-medium text-teal-800">
            Next step: <span className="font-normal text-slate-700">{nextStep}</span>
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

/**
 * Native <details>/<summary> disclosure section following Modern Web Guidance:
 * no headings inside <summary>, keyboard and find-in-page friendly.
 */
export function DisclosureSection({
  summary,
  defaultOpen = false,
  children,
  className,
}: {
  summary: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <details
      open={defaultOpen}
      className={cn('cb-disclosure rounded-lg border border-slate-200 bg-slate-50/70', className)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-[#0a1f3d] select-none hover:bg-slate-100/80 rounded-lg">
        <ChevronDown className="cb-disclosure-icon h-4 w-4 shrink-0 text-teal-700 transition-transform" aria-hidden="true" />
        <span>{summary}</span>
      </summary>
      <div className="border-t border-slate-200/80 px-3.5 py-3 text-xs text-slate-700">
        {children}
      </div>
    </details>
  );
}
