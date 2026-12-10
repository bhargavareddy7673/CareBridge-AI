import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Info,
  Loader2,
  ShieldAlert,
  X,
} from 'lucide-react';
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
    sm: 'px-3 py-2 text-sm min-h-10 sm:min-h-9',
    md: 'px-4 py-2.5 text-sm min-h-11',
    lg: 'px-5 py-3 text-base min-h-12',
  };
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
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
    <div
      className={cn('rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs min-w-0', className)}
      {...props}
    >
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
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight',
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
    info: <Info className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />,
    warning: <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />,
    danger: <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />,
    success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />,
  };
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-xl border p-3.5 text-sm', styles[tone], className)}
    >
      <span className="mt-0.5">{icons[tone]}</span>
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold text-slate-900">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-slate-600">
      <Loader2 className="h-6 w-6 animate-spin text-teal-700" aria-hidden="true" />
      <p className="text-sm font-medium text-center">{label}</p>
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
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 sm:p-10 text-center">
      <p className="text-base font-semibold text-slate-900">{title}</p>
      <p className="mt-1.5 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function useNativeDialog(
  ref: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
  lightDismiss = true
) {
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [ref, open]);

  // Fallback light-dismiss when closedby="any" is unsupported (Safari)
  useEffect(() => {
    const dlg = ref.current;
    if (!dlg || !lightDismiss) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        onClose();
      }
    };
    dlg.addEventListener('pointerdown', onDown);
    dlg.addEventListener('pointerup', onUp);
    return () => {
      dlg.removeEventListener('pointerdown', onDown);
      dlg.removeEventListener('pointerup', onUp);
    };
  }, [ref, lightDismiss, onClose]);
}

/**
 * Accessible native <dialog> modal following Modern Web Guidance:
 * uses showModal(), closedby="any" with Safari fallback, and overscroll containment.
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
  useNativeDialog(ref, open, onClose, true);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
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
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[75dvh] overflow-y-auto p-5">{children}</div>
    </dialog>
  );
}

/**
 * Mobile bottom sheet / desktop centered sheet powered by native <dialog>.
 * Anchors to the bottom edge on narrow viewports (<640px) for thumb-friendly filter & quick forms.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useNativeDialog(ref, open, onClose, true);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="cb-bottom-sheet m-auto w-[min(100vw,640px)] rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-slate-300 sm:hidden" aria-hidden="true" />
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
        <h1 id={titleId} className="text-base sm:text-lg font-semibold text-[#0a1f3d]">
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="max-h-[68dvh] overflow-y-auto p-4 sm:p-5">{children}</div>
      {footer && (
        <div className="border-t border-slate-200 bg-slate-50/90 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-end gap-2">
          {footer}
        </div>
      )}
    </dialog>
  );
}

/**
 * Accessible toggletip ("?") explaining healthcare/regulatory concepts cleanly
 * without overflowing narrow 360px screens.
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
        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-[#0a1f3d] cursor-pointer"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={tipId}
          role="tooltip"
          className="fixed left-4 right-4 bottom-20 z-50 rounded-2xl border border-slate-200 bg-white p-3.5 text-left text-xs font-normal leading-relaxed text-slate-700 shadow-xl sm:absolute sm:left-0 sm:right-auto sm:bottom-auto sm:top-full sm:mt-1.5 sm:w-72"
        >
          <span className="mb-1 flex items-center justify-between gap-2 font-semibold text-[#0a1f3d]">
            <span>{label}</span>
            <span className="text-[11px] font-medium text-teal-700 sm:hidden">Tap outside to close</span>
          </span>
          <span>{text}</span>
        </span>
      )}
    </span>
  );
}

/**
 * Clean 1-2 sentence page intro telling ordinary users what a screen does
 * and the simplest action to take next.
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
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
      <div className="space-y-1 max-w-3xl">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0a1f3d]">{title}</h1>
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
 * Native <details>/<summary> disclosure section (Modern Web Guidance).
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
      className={cn('cb-disclosure rounded-xl border border-slate-200 bg-slate-50/70', className)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold text-[#0a1f3d] select-none hover:bg-slate-100/80 rounded-xl">
        <ChevronDown className="cb-disclosure-icon h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
        <span>{summary}</span>
      </summary>
      <div className="border-t border-slate-200/80 px-4 py-3 text-xs sm:text-sm text-slate-700">
        {children}
      </div>
    </details>
  );
}

/**
 * Accessible horizontal scrollable pill strip for categories & filters.
 */
export function HorizontalPillBar({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div role="region" aria-label={label} className="cb-scroll-strip min-w-0 max-w-full py-1">
      {children}
    </div>
  );
}

/**
 * Consumer order-tracker style horizontal/vertical step indicator.
 */
export interface TrackerStep {
  key: string;
  label: string;
  state: 'done' | 'current' | 'todo' | 'halted';
  caption?: string;
}

export function StepTracker({ steps, label = 'Progress' }: { steps: TrackerStep[]; label?: string }) {
  return (
    <nav aria-label={label}>
      <ol className="grid gap-2 sm:grid-cols-5">
        {steps.map((step, idx) => {
          const isDone = step.state === 'done';
          const isCurrent = step.state === 'current';
          const isHalted = step.state === 'halted';
          return (
            <li
              key={step.key}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'flex items-start gap-2.5 rounded-xl border p-2.5 text-xs',
                isDone
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                  : isCurrent
                  ? 'border-teal-300 bg-teal-50 text-[#0a1f3d] font-semibold'
                  : isHalted
                  ? 'border-rose-200 bg-rose-50/80 text-rose-950'
                  : 'border-slate-200 bg-slate-50/60 text-slate-500'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  isDone
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                    ? 'bg-teal-700 text-white'
                    : isHalted
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-200 text-slate-700'
                )}
              >
                {isDone ? <Check className="h-3 w-3" /> : isHalted ? '!' : idx + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block leading-snug">{step.label}</span>
                {step.caption && <span className="mt-0.5 block font-normal text-[11px] opacity-80">{step.caption}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
