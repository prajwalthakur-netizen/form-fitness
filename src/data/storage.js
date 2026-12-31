
import { migrateCategoriesData } from "./categories";
import { DATA_VERSION, STORAGE_KEY, createDefaultData } from "./defaults";
import { cleanupExpiredSessions } from "./history";
import { migrateLogsData } from "./logs";
import { seedDefaultExercisesData } from "./seedExercises";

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
      (parsed.version !== 1 && parsed.version !== DATA_VERSION) ||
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
      sessionLog: Array.isArray(parsed.sessionLog) ? parsed.sessionLog : [],
      exerciseLog: Array.isArray(parsed.exerciseLog) ? parsed.exerciseLog : [],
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

function sanitizeLegacyActiveDraft(activeSession) {
  if (!activeSession || typeof activeSession !== "object") {
    return null;
  }

  if (activeSession.draftFormat === 2) {
    return activeSession;
  }

  // Old draft created when pre-filling was active: clear unsaved pre-filled values
  // while preserving actually-saved sets, notes, and workout structure.
  const exercises = Array.isArray(activeSession.exercises)
    ? activeSession.exercises.map((ex) => ({
        ...ex,
        sets: Array.isArray(ex.sets)
          ? ex.sets.map((s) =>
              s && s.saved
                ? s
                : {
                    ...s,
                    weight: "",
                    reps: "",
                    saved: false,
                    savedWeight: null,
                    savedReps: null,
                  }
            )
          : [],
      }))
    : [];

  return {
    ...activeSession,
    draftFormat: 2,
    exercises,
  };
}

export function initializeData() {
  const data = loadData();
  const migratedCategories = migrateCategoriesData(data);
  // Seed missing default exercises safely without duplicating or overwriting user data
  const seededData = seedDefaultExercisesData(migratedCategories);
  // Backfill permanent logs BEFORE trimming expired 35-day sessions
  const migratedLogs = migrateLogsData(seededData, DATA_VERSION);
  const cleanedData = cleanupExpiredSessions(migratedLogs);

  const sanitizedDraft = sanitizeLegacyActiveDraft(cleanedData.activeSession);
  const finalData =
    sanitizedDraft !== cleanedData.activeSession
      ? { ...cleanedData, activeSession: sanitizedDraft }
      : cleanedData;

  if (finalData !== data) {
    saveData(finalData);
  }

  return finalData;
}
