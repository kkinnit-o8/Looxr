import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export type ActionTone = 'primary' | 'danger' | 'default';

export interface DialogAction<T extends string = string> {
  id: T;
  label: string;
  tone?: ActionTone;
}

export interface ChooseOptions<T extends string = string> {
  title: string;
  message?: ReactNode;
  actions: DialogAction<T>[];
  cancelLabel?: string;
}

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  tone?: ActionTone;
  cancelLabel?: string;
}

interface DialogApi {
  /** Show a bottom sheet with several actions; resolves with the chosen id, or null if cancelled. */
  choose<T extends string>(options: ChooseOptions<T>): Promise<T | null>;
  /** Show a confirmation sheet; resolves true if confirmed. */
  confirm(options: ConfirmOptions): Promise<boolean>;
}

const DialogContext = createContext<DialogApi | null>(null);

interface OpenDialog {
  options: ChooseOptions;
  resolve: (value: string | null) => void;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const firstButton = useRef<HTMLButtonElement>(null);

  const choose = useCallback(<T extends string>(options: ChooseOptions<T>) => {
    return new Promise<T | null>((resolve) => {
      setOpen({ options, resolve: resolve as (value: string | null) => void });
    });
  }, []);

  const confirm = useCallback(
    async (options: ConfirmOptions) => {
      const result = await choose({
        title: options.title,
        message: options.message,
        cancelLabel: options.cancelLabel,
        actions: [{ id: 'confirm', label: options.confirmLabel ?? 'OK', tone: options.tone ?? 'primary' }],
      });
      return result === 'confirm';
    },
    [choose],
  );

  const close = useCallback(
    (value: string | null) => {
      open?.resolve(value);
      setOpen(null);
    },
    [open],
  );

  useEffect(() => {
    if (!open) return;
    firstButton.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  const api = useMemo(() => ({ choose, confirm }), [choose, confirm]);

  return (
    <DialogContext.Provider value={api}>
      {children}
      {open && (
        <div className="sheet-backdrop" onClick={() => close(null)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sheet-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-grabber" aria-hidden="true" />
            <h2 id="sheet-title" className="sheet-title">
              {open.options.title}
            </h2>
            {open.options.message && <div className="sheet-message">{open.options.message}</div>}
            <div className="sheet-actions">
              {open.options.actions.map((action, i) => (
                <button
                  key={action.id}
                  ref={i === 0 ? firstButton : undefined}
                  type="button"
                  className={`btn ${action.tone === 'danger' ? 'btn-danger' : action.tone === 'primary' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => close(action.id)}
                >
                  {action.label}
                </button>
              ))}
              <button type="button" className="btn btn-ghost" onClick={() => close(null)}>
                {open.options.cancelLabel ?? 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error('useDialog must be used inside <DialogProvider>');
  return api;
}
