import { Capacitor } from "@capacitor/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { ToastProvider } from "./components/ToastContext.jsx";
import { StoreProvider } from "./state/StoreContext.jsx";
import "./index.css";

async function handleServiceWorkerLifecycle() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  if (Capacitor.isNativePlatform()) {
    // Native Android APK must always load freshly bundled assets from Capacitor,
    // never from a stale Workbox service worker cache.
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      const hadController = Boolean(navigator.serviceWorker.controller);
      let unregisteredAny = false;

      await Promise.all(
        registrations.map(async (reg) => {
          const ok = await reg.unregister();
          if (ok) unregisteredAny = true;
        })
      );

      // Clear stale Cache Storage assets only (never touches localStorage / IndexedDB)
      if ("caches" in window) {
        const cacheNames = await window.caches.keys();
        await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
      }

      // If an old SW was actively controlling this page on upgrade, reload once
      // so the WebView immediately serves the new APK's bundled assets.
      if (
        (hadController || unregisteredAny) &&
        !window.sessionStorage.getItem("form-sw-cleaned")
      ) {
        window.sessionStorage.setItem("form-sw-cleaned", "1");
        window.location.reload();
      }
    } catch (error) {
      console.error("Native service worker cleanup failed:", error);
    }
    return;
  }

  // Web PWA: keep offline caching and auto-update registration enabled in production.
  if (import.meta.env.PROD) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("PWA service worker registration failed:", error);
      });
    });
  }
}

handleServiceWorkerLifecycle();

// Prevent long-press copy/context menus on non-editable UI text
if (typeof document !== "undefined") {
  document.addEventListener("contextmenu", (event) => {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest("input, textarea, [contenteditable='true']")
    ) {
      return;
    }
    event.preventDefault();
  });
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <StoreProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </StoreProvider>
  </StrictMode>
);
