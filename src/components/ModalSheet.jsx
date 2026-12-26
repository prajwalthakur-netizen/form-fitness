import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useBackHandler } from "../utils/backHandler.js";

/**
 * Shared viewport-aware modal dialog rendered via a React portal to document.body.
 * Prevents clipping by overflow/transform ancestors, locks background scroll
 * without jumping the page, tracks visualViewport for mobile keyboards, and
 * integrates cleanly with the Android back button.
 */
export function ModalSheet({
  open,
  onClose,
  labelledBy,
  centered = true,
  className = "",
  children,
}) {
  const [viewportStyle, setViewportStyle] = useState(null);

  useBackHandler(open, () => {
    onClose?.();
    return true;
  });

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === "undefined" || !window.visualViewport) {
      return undefined;
    }

    const vv = window.visualViewport;
    let raf = 0;

    function syncViewport() {
      raf = 0;
      const height = Math.round(vv.height);
      const offsetTop = Math.max(0, Math.round(vv.offsetTop));
      setViewportStyle({
        height: `${height}px`,
        top: `${offsetTop}px`,
        bottom: "auto",
      });
    }

    function schedule() {
      if (!raf) raf = window.requestAnimationFrame(syncViewport);
    }

    schedule();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`sheet-backdrop ${centered ? "is-centered" : ""}`}
      style={viewportStyle ?? undefined}
      role="presentation"
      onClick={onClose}
    >
      <div
        className={`bottom-sheet ${centered ? "is-centered" : ""} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
      >
        {!centered && <div className="sheet-handle" />}
        {children}
      </div>
    </div>,
    document.body
  );
}
