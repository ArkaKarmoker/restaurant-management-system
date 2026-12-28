import React, { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { Button } from "./Button";

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px] modal-backdrop-in no-print"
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
          "w-full rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xl shadow-slate-900/15 max-h-[90vh] overflow-y-auto modal-dialog-in",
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

/**
 * Refined destructive-action confirmation modal with centered icon medallion,
 * crisp typography, separated action tray, and Escape/backdrop dismissal.
 */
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
}) => {
  const titleId = useId();
  const descId = useId();
  const isDeleteAction = /delete|remove/i.test(`${title} ${confirmLabel}`);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) {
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
  }, [open, isPending, onOpenChange]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px] modal-backdrop-in no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) {
          onOpenChange(false);
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="relative w-full max-w-[416px] overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/20 modal-dialog-in"
      >
        <button
          type="button"
          disabled={isPending}
          onClick={() => onOpenChange(false)}
          aria-label={`Close ${title}`}
          className="absolute right-4 top-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 transition"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="bg-[radial-gradient(ellipse_at_top,_rgba(244,63,94,0.09),_transparent_68%)] px-6 pt-7 pb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-rose-200/80 bg-rose-50 text-rose-600 ring-8 ring-rose-50/70">
            {isDeleteAction ? (
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            )}
          </div>

          <h3
            id={titleId}
            className="mt-5 text-[18px] font-extrabold tracking-tight text-slate-900"
          >
            {title}
          </h3>
          <p id={descId} className="mt-2 text-sm leading-relaxed text-slate-500">
            {description}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-4">
          <Button
            variant="secondary"
            size="md"
            className="w-full h-10 rounded-xl border border-slate-200/90 bg-white font-semibold text-slate-700 hover:bg-slate-50 shadow-none"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          <Button
            variant="danger"
            size="md"
            className="w-full h-10 rounded-xl font-semibold shadow-sm shadow-rose-600/20"
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {pendingLabel}
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
};
