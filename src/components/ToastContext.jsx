import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icons.jsx";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "success", duration) => {
      if (!message) return;
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const timeout = duration ?? (type === "error" ? 3800 : 2600);

      setToasts((prev) => [...prev.slice(-2), { id, message, type }]);

      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, timeout);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const portalTarget = typeof document !== "undefined" ? document.body : null;

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      {portalTarget &&
        toasts.length > 0 &&
        createPortal(
          <div className="toast-viewport" role="region" aria-label="Notifications">
            {toasts.map((toast) => (
              <button
                key={toast.id}
                type="button"
                className={`toast-item ${toast.type === "error" ? "is-error" : "is-success"}`}
                role="status"
                aria-live="polite"
                onClick={() => dismissToast(toast.id)}
              >
                <span className="toast-icon">
                  <Icon
                    name={toast.type === "error" ? "close" : "check"}
                    size={15}
                  />
                </span>
                <span className="toast-text">{toast.message}</span>
              </button>
            ))}
          </div>,
          portalTarget
        )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside ToastProvider.");
  }
  return ctx;
}
