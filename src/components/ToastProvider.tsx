import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  message?: string;
}

interface ToastContextValue {
  showToast: (input: { tone: ToastTone; title: string; message?: string }) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => undefined,
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

interface ToastProviderProps {
  enabled: boolean;
  children: ReactNode;
}

export function ToastProvider({ enabled, children }: ToastProviderProps) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (input: { tone: ToastTone; title: string; message?: string }) => {
      if (!enabled && input.tone !== 'error') return;
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setItems((prev) => [...prev.slice(-3), { id, ...input }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    [enabled]
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-viewport no-print" aria-live="polite" aria-relevant="additions">
        {items.map((item) => (
          <div key={item.id} className={`toast-card is-${item.tone}`} role="status">
            <span className="toast-icon" aria-hidden="true">
              {item.tone === 'success' ? (
                <CheckCircle2 size={18} />
              ) : item.tone === 'error' ? (
                <AlertCircle size={18} />
              ) : (
                <Info size={18} />
              )}
            </span>
            <div className="toast-body">
              <strong>{item.title}</strong>
              {item.message && <p>{item.message}</p>}
            </div>
            <button
              type="button"
              className="toast-close"
              aria-label="Tutup pemberitahuan"
              onClick={() => dismiss(item.id)}
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
