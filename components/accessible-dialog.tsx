"use client";

import { useEffect, useRef } from "react";

type AccessibleDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
};

/**
 * Native HTML <dialog> wrapper providing modal focus trapping, Escape-key
 * dismissal, and focus restoration back to the triggering element.
 */
export function AccessibleDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  onClose,
}: AccessibleDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    } else if (!open && dialog.open) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
  }, [open]);

  function handleClose() {
    onClose();
    previousFocusRef.current?.focus();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="accessible-dialog-title"
      aria-describedby="accessible-dialog-desc"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      className="m-auto w-full max-w-md rounded-xl border border-slate-300 bg-white p-6 text-slate-900 shadow-xl"
    >
      <h2 id="accessible-dialog-title" className="text-lg font-bold text-slate-900">
        {title}
      </h2>
      <p id="accessible-dialog-desc" className="mt-2 text-sm text-slate-700">
        {description}
      </p>
      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          onClick={handleClose}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            handleClose();
          }}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
