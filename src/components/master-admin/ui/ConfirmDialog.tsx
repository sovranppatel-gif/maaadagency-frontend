"use client";

import { AlertTriangle } from "lucide-react";
import { Modal } from "./Modal";

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = true,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title="" size="sm">
      <div className="flex flex-col items-center text-center">
        <span
          className={
            destructive
              ? "flex h-12 w-12 items-center justify-center rounded-card bg-danger-soft text-danger"
              : "flex h-12 w-12 items-center justify-center rounded-card bg-info-soft text-info"
          }
        >
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h3 className="mt-4 text-base font-bold text-fg">{title}</h3>
        <p className="mt-1.5 text-sm text-muted">{description}</p>
        <div className="mt-6 flex w-full gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-control border border-border bg-surface py-2.5 text-sm font-bold text-fg transition-colors hover:bg-surface-2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={
              destructive
                ? "flex-1 rounded-control bg-danger py-2.5 text-sm font-bold text-accent-fg transition-opacity hover:opacity-90"
                : "flex-1 rounded-control bg-accent py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
