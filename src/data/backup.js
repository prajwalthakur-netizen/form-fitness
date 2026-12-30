import { migrateCategoriesData } from "./categories";
import { DATA_VERSION } from "./defaults";
import { migrateLogsData } from "./logs";
import { getLocalDateKey } from "../utils/date";

export function createBackup(data) {
  return {
    app: "FORM Fitness",
    version: DATA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function getBackupFilename() {
  return `form-fitness-backup-${getLocalDateKey()}.json`;
}

export function isNativeBackupAvailable() {
  return (
    typeof window !== "undefined" &&
    typeof window.FormNative?.exportBackup === "function" &&
    typeof window.FormNative?.importBackup === "function"
  );
}

export function downloadBackup(data) {
  const backup = createBackup(data);
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = getBackupFilename();

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}

export function parseBackupText(text) {
  let backup;

  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }

  const data = backup?.data;

  const backupVersion = backup?.version;
  const dataVersion = data?.version;
  const isCompatibleVersion =
    (backupVersion === 1 || backupVersion === DATA_VERSION) &&
    (dataVersion === 1 || dataVersion === DATA_VERSION);

  if (
    backup?.app !== "FORM Fitness" ||
    !isCompatibleVersion ||
    !data ||
    !data.exercises ||
    !data.workouts ||
    !Array.isArray(data.schedule) ||
    data.schedule.length !== 7 ||
    !Array.isArray(data.sessions) ||
    !data.lastPerformance ||
    !data.settings
  ) {
    throw new Error("This file is not a valid compatible FORM backup.");
  }

  const migratedCategories = migrateCategoriesData(data);
  return migrateLogsData(migratedCategories, DATA_VERSION);
}

export async function readBackupFile(file) {
  if (!file) {
    throw new Error("No backup file was selected.");
  }

  const text = await file.text();
  return parseBackupText(text);
}
