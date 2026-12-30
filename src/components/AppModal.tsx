import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface AppModalProps {
  open?: boolean;
  onClose?: () => void;
  ariaLabel?: string;
  children: ReactNode;
  className?: string;
  zIndexClass?: string;
  backdropClassName?: string;
  disableBackdropClose?: boolean;
  disableEscapeClose?: boolean;
}

/**
 * Portal-based modal that always mounts directly on document.body so it
 * escapes any route animation transform, overflow clipping, or lower
 * stacking context — appearing centered in the user's current viewport
 * without ever needing to scroll to find it.
 */
export function AppModal({
  open = true,
  onClose,
  ariaLabel,
  children,
  className = '',
  zIndexClass = 'z-[200]',
  backdropClassName = 'bg-slate-900/55 backdrop-blur-[2px]',
  disableBackdropClose = false,
  disableEscapeClose = false,
}: AppModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (!disableEscapeClose && e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, disableEscapeClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-3 sm:p-5 overflow-y-auto ${backdropClassName} ${className}`}
      onClick={(e) => {
        if (!disableBackdropClose && e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      {children}
    </div>,
    document.body
  );
}
