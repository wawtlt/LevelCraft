import { useEffect, useId, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Optional second, non-destructive choice shown between cancel and confirm. */
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/** Modal confirmation built on the native <dialog> (focus trap + Esc handled by the browser). */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger,
  onConfirm,
  onCancel,
  secondaryLabel,
  onSecondary,
}: ConfirmDialogProps) {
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
        onCancel();
      }}
      className="m-auto w-96 rounded-lg border border-line-strong bg-panel-raised p-0 text-fg shadow-2xl backdrop:bg-black/60"
    >
      {open && (
        <div className="p-4">
          <h2 id={titleId} className="text-sm font-semibold">
            {title}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-fg-muted">{message}</p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={onCancel}
              className="h-7 rounded-md border border-line-strong px-3 text-xs text-fg hover:bg-panel"
            >
              {cancelLabel}
            </button>
            {secondaryLabel && onSecondary && (
              <button
                type="button"
                onClick={onSecondary}
                className="h-7 max-w-48 truncate rounded-md bg-accent px-3 text-xs font-medium text-white hover:brightness-110"
              >
                {secondaryLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onConfirm}
              className={[
                'h-7 rounded-md px-3 text-xs font-medium text-white',
                danger ? 'bg-red-600 hover:bg-red-500' : 'bg-accent hover:brightness-110',
              ].join(' ')}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
