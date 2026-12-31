import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { ModalSheet } from "../components/ModalSheet.jsx";
import { useToast } from "../components/ToastContext.jsx";
import {
  createBackup,
  downloadBackup,
  getBackupFilename,
  isNativeBackupAvailable,
  parseBackupText,
  readBackupFile,
} from "../data/backup.js";
import { migrateCategoriesData } from "../data/categories.js";
import { cleanupExpiredSessions } from "../data/history.js";
import { formatDaysAgo } from "../utils/date.js";

export function SettingsScreen({
  data,
  onToggleTheme,
  onMarkBackedUp,
  onReplaceData,
  onBack,
}) {
  const isLight = data.settings?.theme === "light";
  const fileInputRef = useRef(null);
  const [pendingImport, setPendingImport] = useState(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!isNativeBackupAvailable()) return undefined;

    window.__onNativeExportResult = (resultStatus, message) => {
      if (resultStatus === "ok") {
        onMarkBackedUp();
        showToast(message || "Backup saved successfully.", "success");
      } else if (resultStatus === "error") {
        showToast(message || "Could not export backup.", "error");
      }
    };

    window.__onNativeImportResult = (resultStatus, content, message) => {
      if (resultStatus === "cancelled") return;
      if (resultStatus === "error") {
        showToast(message || "Could not read backup file.", "error");
        return;
      }
      try {
        const imported = parseBackupText(content);
        setPendingImport(imported);
      } catch (error) {
        showToast(error.message || "Could not read backup file.", "error");
      }
    };

    return () => {
      delete window.__onNativeExportResult;
      delete window.__onNativeImportResult;
    };
  }, [onMarkBackedUp, showToast]);

  function handleExport() {
    if (isNativeBackupAvailable()) {
      try {
        const json = JSON.stringify(createBackup(data), null, 2);
        window.FormNative.exportBackup(getBackupFilename(), json);
      } catch {
        showToast("Could not open the file picker.", "error");
      }
      return;
    }

    try {
      downloadBackup(data);
      onMarkBackedUp();
      showToast("Backup file downloaded.", "success");
    } catch {
      showToast("Could not export backup. Please try again.", "error");
    }
  }

  function handleImportClick() {
    if (isNativeBackupAvailable()) {
      window.FormNative.importBackup();
      return;
    }
    fileInputRef.current?.click();
  }

  async function handleFileSelect(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const imported = await readBackupFile(file);
      setPendingImport(imported);
    } catch (error) {
      showToast(error.message || "Could not read backup file.", "error");
    }
  }

  function confirmImport() {
    if (!pendingImport) return;
    try {
      const cleaned = cleanupExpiredSessions(
        migrateCategoriesData({
          ...pendingImport,
          settings: {
            theme: data.settings?.theme ?? "dark",
            ...pendingImport.settings,
          },
        })
      );
      onReplaceData(cleaned);
      setPendingImport(null);
      showToast("Backup restored successfully.", "success");
    } catch (error) {
      setPendingImport(null);
      showToast(error.message || "Failed to replace data.", "error");
    }
  }

  return (
    <section className="screen">
      <button type="button" className="back-button" onClick={onBack}>
        <Icon name="back" size={19} /> Back
      </button>
      <p className="eyebrow">MAKE IT YOURS</p>
      <h1>
        Settings<span className="brand-dot">.</span>
      </h1>

      <div className="settings-group">
        <p className="eyebrow">APPEARANCE</p>
        <div className="setting-row">
          <div className="setting-icon">
            <Icon name={isLight ? "sun" : "moon"} size={20} />
          </div>
          <div className="setting-info">
            <strong>{isLight ? "Light mode" : "Dark mode"}</strong>
            <span className="muted">
              {isLight
                ? "Blue & white frosted glass"
                : "Black & yellow frosted glass"}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isLight}
            aria-label="Toggle light mode"
            className={`theme-switch ${isLight ? "is-light" : ""}`}
            onClick={onToggleTheme}
          >
            <span className="theme-switch-thumb" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="settings-group">
        <p className="eyebrow">BACKUP &amp; RESTORE</p>

        <div className="setting-card-stack">
          <div className="setting-row">
            <div className="setting-icon">
              <Icon name="download" size={20} />
            </div>
            <div className="setting-info">
              <strong>Export backup</strong>
              <span className="muted">
                Last backup: {formatDaysAgo(data.settings?.lastBackupAt)}
              </span>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={handleExport}
            >
              Export
            </button>
          </div>

          <div className="setting-row">
            <div className="setting-icon">
              <Icon name="upload" size={20} />
            </div>
            <div className="setting-info">
              <strong>Import backup</strong>
              <span className="muted">Replaces all current data</span>
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={handleImportClick}
            >
              Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelect}
              hidden
            />
          </div>
        </div>
      </div>

      <div className="settings-group">
        <p className="eyebrow">DATA &amp; PRIVACY</p>
        <div className="setting-row">
          <div className="setting-icon">
            <Icon name="history" size={20} />
          </div>
          <div className="setting-info">
            <strong>Stored on this device</strong>
            <span className="muted">
              No account, no cloud, works offline. Keeps 35 days of session history.
            </span>
          </div>
        </div>
      </div>

      <ModalSheet
        open={Boolean(pendingImport)}
        onClose={() => setPendingImport(null)}
        labelledBy="import-title"
      >
        <h2 id="import-title">Replace current data?</h2>
        <p className="muted">
          This backup contains{" "}
          <strong>{Object.keys(pendingImport?.workouts ?? {}).length} workouts</strong>,{" "}
          <strong>{Object.keys(pendingImport?.exercises ?? {}).length} exercises</strong>, and{" "}
          <strong>{(pendingImport?.sessions ?? []).length} sessions</strong>. Importing will
          replace everything currently stored on this device.
        </p>
        <div className="sheet-actions">
          <button
            type="button"
            className="secondary-button big-tap"
            onClick={() => setPendingImport(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="primary-button big-tap"
            onClick={confirmImport}
          >
            Replace data
          </button>
        </div>
      </ModalSheet>
    </section>
  );
}
