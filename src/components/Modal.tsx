import React, { useRef, useEffect, useId } from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | 'full';
}

export const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = 'lg' }) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const sizeClass = {
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
    full: 'max-w-[95vw] h-[95vh] flex flex-col',
  }[size];

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const modal = bodyRef.current?.closest<HTMLElement>('[aria-modal="true"]');
    const timer = setTimeout(() => {
      if (!modal?.contains(document.activeElement)) {
        const input = bodyRef.current?.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled), textarea:not(:disabled)');
        (input ?? modal)?.focus();
      }
    }, 50);
    const handleKey = (event: KeyboardEvent) => {
      const openDialogs = document.querySelectorAll('[aria-modal="true"]');
      if (event.defaultPrevented || openDialogs[openDialogs.length - 1] !== modal) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === 'Tab' && modal) {
        const focusable = [...modal.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]',
        )].filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
        const first = focusable[0];
        const last = focusable.at(-1);
        if (!first || (event.shiftKey && (document.activeElement === first || document.activeElement === modal))
          || (!event.shiftKey && document.activeElement === last)) {
          event.preventDefault();
          ((event.shiftKey ? last : first) ?? modal).focus();
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKey);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected && modal?.contains(document.activeElement)) {
        previousFocus.focus();
      }
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-background/80 backdrop-blur-sm"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className={`relative w-full ${sizeClass} bg-surface-container rounded-3xl border border-outline-variant/20 shadow-2xl overflow-hidden`}
          >
            <header className="px-4 sm:px-8 py-4 sm:py-6 border-b border-outline-variant/10 flex justify-between items-center bg-surface-container-high shrink-0">
              <h3 id={titleId} className="text-base sm:text-xl font-headline font-bold text-on-surface">{title}</h3>
              <button
                type="button"
                aria-label="Close dialog"
                onClick={onClose}
                className="p-2 hover:bg-surface-container-highest rounded-full transition-colors text-outline hover:text-on-surface shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </header>
            <div ref={bodyRef} className={`p-4 sm:p-8 overflow-y-auto custom-scrollbar ${size === 'full' ? 'flex-1' : 'max-h-[80vh] sm:max-h-[70vh]'}`}>
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
