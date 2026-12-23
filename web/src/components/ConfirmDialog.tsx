import { AlertDialog } from "@base-ui/react/alert-dialog";
import clsx from "clsx";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  destructive = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs transition-opacity duration-150" />
        <AlertDialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <AlertDialog.Popup className="panel-enter w-full max-w-md rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)] focus:outline-none">
            <AlertDialog.Title className="font-display text-[19px] font-bold text-[var(--text-primary)]">
              {title}
            </AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-[14.5px] leading-[1.55] text-[var(--text-muted)]">
              {description}
            </AlertDialog.Description>
            <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
              <AlertDialog.Close className="btn-secondary">
                {cancelLabel}
              </AlertDialog.Close>
              <button
                type="button"
                onClick={() => {
                  onConfirm();
                  onOpenChange(false);
                }}
                className={clsx(destructive ? "btn-destructive" : "btn-primary")}
              >
                {confirmLabel}
              </button>
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
