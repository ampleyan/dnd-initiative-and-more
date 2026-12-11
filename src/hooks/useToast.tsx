import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, action?: ToastAction) => void;
  showSuccess: (message: string) => void;
  showError: (message: string) => void;
  showWarning: (message: string) => void;
}

// ── Context ───────────────────────────────────────────────────────────────────

const ToastContext = createContext<ToastContextValue | null>(null);

// ── Provider ──────────────────────────────────────────────────────────────────

const AUTO_DISMISS_MS: Record<ToastType, number> = {
  success: 3000,
  info: 3500,
  warning: 5000,
  error: 7000,
};

const ICON: Record<ToastType, LucideIcon> = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

// Dark surface for every toast; the icon carries the meaning (Fixed Meaning Rule).
const ICON_STYLE: Record<ToastType, string> = {
  success: 'text-emerald-400',
  error:   'text-red-400',
  warning: 'text-amber-400',
  info:    'text-on-surface-variant',
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
    const timer = timers.current.get(id);
    if (timer) { clearTimeout(timer); timers.current.delete(id); }
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'info', action?: ToastAction) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts(prev => [...prev.slice(-4), { id, message, type, action }]); // max 5 at once
    // Toasts with an action stay a little longer so there is time to reach for Undo.
    const timer = setTimeout(() => dismiss(id), AUTO_DISMISS_MS[type] + (action ? 2500 : 0));
    timers.current.set(id, timer);
  }, [dismiss]);

  const showSuccess = useCallback((m: string) => showToast(m, 'success'), [showToast]);
  const showError   = useCallback((m: string) => showToast(m, 'error'),   [showToast]);
  const showWarning = useCallback((m: string) => showToast(m, 'warning'), [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, showSuccess, showError, showWarning }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

// ── Container ─────────────────────────────────────────────────────────────────

function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  return (
    <div role="status" aria-live="polite" className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none">
      {toasts.map(toast => {
        const Icon = ICON[toast.type];
        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container-highest py-1 pl-4 pr-1 text-sm text-on-surface shadow-2xl"
          >
            <Icon className={cn('size-4 shrink-0', ICON_STYLE[toast.type])} aria-hidden="true" />
            <span className="flex-1 py-2 leading-snug">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => { toast.action!.onClick(); onDismiss(toast.id); }}
                className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-bold text-primary hover:bg-primary/10"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-on-surface-variant hover:text-on-surface"
              aria-label="Dismiss"
            >
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

/** Same as useToast, but returns null outside a provider (for components also rendered in isolation). */
export function useOptionalToast(): ToastContextValue | null {
  return useContext(ToastContext);
}
