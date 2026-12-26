import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import {
  createBackup,
  downloadBackup,
  getBackupFilename,
  isNativeBackupAvailable,
  parseBackupText,
  readBackupFile,
} from "../data/backup.js";
import { cleanupExpiredSessions } from "../data/history.js";
import { useBackHandler } from "../utils/backHandler.js";
import { formatDaysAgo } from "../utils/date.js";

export function SettingsScreen({
  data,
  lightTheme,
  setLightTheme,
  onMarkBackedUp,
  onReplaceData,
  onBack,
}) {
  const fileInputRef = useRef(null);
  const [pendingImport, setPendingImport] = useState(null);
  const [status, setStatus] = useState({ type: "", message: "" });

  useBackHandler(Boolean(pendingImport), () => {
    setPendingImport(null);
    return true;
  });

  useEffect(() => {
    if (!isNativeBackupAvailable()) return undefined;

    window.__onNativeExportResult = (resultStatus, message) => {
      if (resultStatus === "ok") {
        onMarkBackedUp();
        setStatus({
          type: "success",
          message: message || "Backup saved successfully.",
        });
      } else if (resultStatus === "error") {
        setStatus({
          type: "error",
          message: message || "Could not export backup.",
        });
      }
    };

    window.__onNativeImportResult = (resultStatus, content, message) => {
      if (resultStatus === "cancelled") return;
      if (resultStatus === "error") {
        setStatus({
          type: "error",
          message: message || "Could not read backup file.",
        });
        return;
      }
      try {
        const imported = parseBackupText(content);
        setPendingImport(imported);
        setStatus({ type: "", message: "" });
      } catch (error) {
        setStatus({
          type: "error",
          message: error.message || "Could not read backup file.",
        });
      }
    };

    return () => {
      delete window.__onNativeExportResult;
      delete window.__onNativeImportResult;
    };
  }, [onMarkBackedUp]);

  function handleExport() {
    if (isNativeBackupAvailable()) {
      try {
        const json = JSON.stringify(createBackup(data), null, 2);
        window.FormNative.exportBackup(getBackupFilename(), json);
      } catch {
        setStatus({
          type: "error",
          message: "Could not open the file picker.",
        });
      }
      return;
    }

    try {
      downloadBackup(data);
      onMarkBackedUp();
      setStatus({ type: "success", message: "Backup file downloaded." });
    } catch {
      setStatus({
        type: "error",
        message: "Could not export backup. Please try again.",
      });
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
      setStatus({ type: "", message: "" });
    } catch (error) {
      setStatus({
        type: "error",
        message: error.message || "Could not read backup file.",
      });
    }
  }

  function confirmImport() {
    if (!pendingImport) return;
    try {
      const cleaned = cleanupExpiredSessions({
        ...pendingImport,
        settings: {
          theme: data.settings?.theme ?? "dark",
          ...pendingImport.settings,
        },
      });
      onReplaceData(cleaned);
      setPendingImport(null);
      setStatus({
        type: "success",
        message: "Backup restored successfully.",
      });
    } catch (error) {
      setPendingImport(null);
      setStatus({
        type: "error",
        message: error.message || "Failed to replace data.",
      });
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
            <Icon name={lightTheme ? "sun" : "moon"} size={20} />
          </div>
          <div className="setting-info">
            <strong>{lightTheme ? "Light theme" : "Dark theme"}</strong>
            <span className="muted">Choose your appearance</span>
          </div>
          <button
            type="button"
            className={`toggle ${lightTheme ? "on" : ""}`}
            onClick={setLightTheme}
            role="switch"
            aria-checked={lightTheme}
            aria-label="Toggle light theme"
          >
            <span />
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

        {status.message && (
          <p
            className={`settings-status ${status.type === "error" ? "is-error" : "is-success"}`}
            role="status"
          >
            {status.message}
          </p>
        )}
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
              No account, no cloud, works offline. Keeps 21 days of session history.
            </span>
          </div>
        </div>
      </div>

      {pendingImport && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setPendingImport(null)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <h2 id="import-title">Replace current data?</h2>
            <p className="muted">
              This backup contains{" "}
              <strong>{Object.keys(pendingImport.workouts ?? {}).length} workouts</strong>,{" "}
              <strong>{Object.keys(pendingImport.exercises ?? {}).length} exercises</strong>, and{" "}
              <strong>{(pendingImport.sessions ?? []).length} sessions</strong>. Importing will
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
          </div>
        </div>
      )}
    </section>
  );
}
