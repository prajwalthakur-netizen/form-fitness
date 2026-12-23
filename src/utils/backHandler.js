import { useEffect, useRef } from "react";

const handlers = [];

function handleGlobalBack() {
  for (let i = handlers.length - 1; i >= 0; i -= 1) {
    const entry = handlers[i];
    if (entry.ref.current && entry.ref.current() === true) {
      return true;
    }
  }
  return false;
}

if (typeof window !== "undefined") {
  window.__handleBackButton = handleGlobalBack;
}

/**
 * Registers a LIFO back-button handler while `active` is true.
 * Return `true` from `onBack` (or omit return) to consume the back press.
 */
export function useBackHandler(active, onBack) {
  const ref = useRef(onBack);

  useEffect(() => {
    ref.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!active) return undefined;
    const entry = { ref };
    handlers.push(entry);
    return () => {
      const idx = handlers.indexOf(entry);
      if (idx !== -1) handlers.splice(idx, 1);
    };
  }, [active]);
}
