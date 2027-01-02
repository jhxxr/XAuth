import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./ui";
import { Icon } from "./Icon";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** When false, Escape does not close it (used while a secret is shown). */
  dismissible?: boolean;
  /** A short line under the title. */
  description?: string;
  /** Wider sheet for long forms. */
  wide?: boolean;
};

/** A modal built on <dialog>, which handles focus trapping and the top layer. */
export function Dialog({ open, onClose, title, children, footer, dismissible = true, description, wide }: DialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`sheet ${wide ? "!w-[min(680px,calc(100vw-2rem))]" : ""}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem-4px)] flex-col">
          <div className="flex items-start justify-between shrink-0 gap-4 border-b border-line px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <h2 id={titleId} className="break-all text-base leading-7 font-semibold tracking-tight">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-[0.8125rem] text-ink-soft [overflow-wrap:anywhere]">{description}</p>}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="-mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors hover:bg-ink/[0.06] hover:text-ink"
              >
                <Icon name="x" className="size-4" />
              </button>
            )}
          </div>
          <div className="overflow-y-auto overscroll-contain p-4 sm:px-6 sm:py-5">{children}</div>
          {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line bg-surface-subtle/75 px-4 py-3 sm:px-6">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function FormActions({ form, label, busy, onClose }: { form: string; label: string; busy: boolean; onClose: () => void }) {
  return (
    <>
      <Button variant="ghost" disabled={busy} onClick={onClose}>取消</Button>
      <Button type="submit" form={form} busy={busy}>{label}</Button>
    </>
  );
}

const ToastCtx = createContext<(msg: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; key: number } | null>(null);
  const show = useCallback((msg: string) => setToast({ msg, key: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
        {toast && (
          <p
            key={toast.key}
            className="flex max-w-full items-center gap-2.5 rounded-2xl border-2 border-edge bg-primary px-4 py-3 text-sm font-medium break-all text-primary-ink shadow-card"
          >
            {toast.msg}
          </p>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
