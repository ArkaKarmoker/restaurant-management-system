import React, { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { AlertTriangle, X } from "lucide-react";
import { Button } from "./Button";

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidthClassName?: string;
}

/**
 * Accessible centered modal dialog with Escape-key dismissal, backdrop dismissal,
 * and body scroll lock matching the Sheet dialog interaction model.
 */
export const Modal: React.FC<ModalProps> = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidthClassName = "max-w-lg",
}) => {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpenChange(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onOpenChange]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px] no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onOpenChange(false);
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={clsx(
          "w-full rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto",
          maxWidthClassName
        )}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 id={titleId} className="text-lg font-extrabold text-slate-900">
              {title}
            </h3>
            {description && (
              <p id={descId} className="mt-1 text-xs text-slate-500">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={`Close ${title}`}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
};

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  isPending?: boolean;
  onConfirm: () => void;
}

/** Reusable destructive-action confirmation modal replacing blocking window.confirm alerts. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Delete",
  pendingLabel = "Deleting...",
  cancelLabel = "Cancel",
  isPending = false,
  onConfirm,
}) => (
  <Modal open={open} onOpenChange={onOpenChange} title={title} maxWidthClassName="max-w-md">
    <div className="flex items-start gap-3 rounded-xl bg-rose-50/70 border border-rose-200 p-3.5 text-sm text-rose-900">
      <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
      <p className="text-sm leading-relaxed">{description}</p>
    </div>
    <div className="mt-5 flex justify-end gap-3">
      <Button
        variant="secondary"
        size="md"
        className="shadow-none"
        disabled={isPending}
        onClick={() => onOpenChange(false)}
      >
        {cancelLabel}
      </Button>
      <Button
        variant="danger"
        size="md"
        className="font-bold shadow-none"
        disabled={isPending}
        onClick={onConfirm}
      >
        {isPending ? pendingLabel : confirmLabel}
      </Button>
    </div>
  </Modal>
);
