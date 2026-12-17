import { useEffect, useId, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Tailwind width class. */
  width?: string;
}

/** Modal dialog on the native <dialog> (focus trap + Esc handled by the browser). */
export function Modal({ open, title, onClose, children, footer, width = 'w-[28rem]' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[85vh] ${width} max-w-[95vw] rounded-lg border border-line-strong bg-panel-raised p-0 text-fg shadow-2xl backdrop:bg-black/60`}
    >
      {open && (
        <div className="flex max-h-[calc(85vh-2px)] flex-col">
          <h2 id={titleId} className="shrink-0 border-b border-line px-4 py-3 text-sm font-semibold">
            {title}
          </h2>
          <div className="min-h-0 flex-1 overflow-auto px-4 py-3">{children}</div>
          {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function DialogButton({
  children,
  onClick,
  primary,
  disabled,
  ariaLabel,
}: {
  children: ReactNode;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
  /** Accessible name when the visible text alone is ambiguous (e.g. "Open" in a list). */
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      className={[
        'h-7 rounded-md px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40',
        primary
          ? 'bg-accent font-medium text-white enabled:hover:brightness-110'
          : 'border border-line-strong text-fg enabled:hover:bg-panel',
      ].join(' ')}
    >
      {children}
    </button>
  );
}
