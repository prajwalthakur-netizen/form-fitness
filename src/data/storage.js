
import { migrateCategoriesData } from "./categories";
import { STORAGE_KEY, createDefaultData } from "./defaults";
import { cleanupExpiredSessions } from "./history";

function isBrowser() {
  return typeof window !== "undefined";
}

export function loadData() {
  if (!isBrowser()) {
    return createDefaultData();
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      const initialData = createDefaultData();
      saveData(initialData);
      return initialData;
    }

    const parsed = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.version !== 1 ||
      !parsed.exercises ||
      !parsed.workouts ||
      !Array.isArray(parsed.schedule) ||
      !Array.isArray(parsed.sessions) ||
      !parsed.lastPerformance ||
      !parsed.settings
    ) {
      throw new Error("Stored fitness data has an invalid structure.");
    }

    const defaults = createDefaultData();

    return {
      ...defaults,
      ...parsed,
      settings: {
        ...defaults.settings,
        ...parsed.settings,
      },
      activeSession: parsed.activeSession ?? null,
    };
  } catch (error) {
    console.error("Could not load fitness data:", error);

    // Do not overwrite potentially recoverable user data automatically.
    return createDefaultData();
  }
}

export function saveData(data) {
  if (!isBrowser()) {
    return false;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("Could not save fitness data:", error);
    return false;
  }
}

export async function requestPersistentStorage() {
  if (!isBrowser() || !navigator.storage?.persist) {
    return false;
  }

  try {
    return await navigator.storage.persist();
  } catch (error) {
    console.error("Persistent storage request failed:", error);
    return false;
  }
}

export function initializeData() {
  const data = loadData();
  const migratedData = migrateCategoriesData(data);
  const cleanedData = cleanupExpiredSessions(migratedData);

  if (cleanedData !== data) {
    saveData(cleanedData);
  }

  return cleanedData;
}
