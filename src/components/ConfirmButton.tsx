import React from 'react';
import { cn } from '../lib/utils';

interface ConfirmButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  /** Runs on the second tap. */
  onConfirm: () => void;
  /** What the button says while armed, e.g. "Reveal 3 to players?". */
  confirmLabel: React.ReactNode;
  /** Classes added while armed. */
  armedClassName?: string;
  /** Skip the confirm step (e.g. when the action is harmless right now). */
  skipConfirm?: boolean;
  /** Milliseconds before an armed button quietly disarms. */
  timeoutMs?: number;
}

/**
 * Two-tap button for actions that can't be taken back at the table:
 * the first tap arms it and changes its label, the second tap acts.
 * It disarms on its own after a few seconds or when focus leaves.
 */
export function ConfirmButton({
  onConfirm,
  confirmLabel,
  armedClassName,
  skipConfirm,
  timeoutMs = 4000,
  className,
  children,
  onBlur,
  ...rest
}: ConfirmButtonProps) {
  const [armed, setArmed] = React.useState(false);

  React.useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), timeoutMs);
    return () => window.clearTimeout(timer);
  }, [armed, timeoutMs]);

  return (
    <button
      type="button"
      {...rest}
      data-armed={armed || undefined}
      aria-live="polite"
      onBlur={event => { setArmed(false); onBlur?.(event); }}
      onClick={event => {
        event.stopPropagation();
        if (skipConfirm || armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
      className={cn(className, armed && armedClassName)}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
