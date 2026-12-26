import { useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { useBackHandler } from "../utils/backHandler.js";
import { formatDate, formatDuration } from "../utils/date.js";
import { formatWeight } from "../utils/number.js";

export function HistoryScreen({ sessions, onEditSession, onDeleteSession }) {
  const [selectedId, setSelectedId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useBackHandler(Boolean(confirmDeleteId), () => {
    setConfirmDeleteId(null);
    return true;
  });

  useBackHandler(Boolean(selectedId), () => {
    setSelectedId(null);
    return true;
  });

  const sorted = [...(sessions ?? [])].sort((a, b) => {
    const dateDiff = String(b.date).localeCompare(String(a.date));
    if (dateDiff !== 0) return dateDiff;
    return String(b.finishedAt ?? b.startedAt ?? "").localeCompare(
      String(a.finishedAt ?? a.startedAt ?? "")
    );
  });

  const selectedSession = sorted.find((s) => s.id === selectedId) ?? null;

  if (selectedSession) {
    const isSkipped = selectedSession.status === "skipped";
    const logs = Object.values(selectedSession.exerciseLogs ?? {});
    const duration = isSkipped
      ? ""
      : formatDuration(selectedSession.startedAt, selectedSession.finishedAt);

    return (
      <section className="screen">
        <button
          type="button"
          className="back-button"
          onClick={() => setSelectedId(null)}
        >
          <Icon name="back" size={19} /> Back to History
        </button>

        <p className="eyebrow">{formatDate(selectedSession.date).toUpperCase()}</p>
        <h1>
          {selectedSession.workoutName}
          <span className="brand-dot">.</span>
        </h1>
        {isSkipped ? (
          <div className="empty-state">
            <div className="empty-icon">
              <Icon name="skip" size={26} />
            </div>
            <h3>Workout skipped</h3>
            <p className="muted">
              Marked as skipped on {formatDate(selectedSession.date)}. Your previous exercise records were kept unchanged.
            </p>
          </div>
        ) : (
          <>
            <div className="history-detail-meta">
              <p className="muted">
                {logs.length} {logs.length === 1 ? "exercise" : "exercises"} logged
                {duration ? ` · ${duration}` : ""}
              </p>
              {onEditSession && (
                <button
                  type="button"
                  className="secondary-button history-edit-btn"
                  onClick={() => onEditSession(selectedSession)}
                >
                  <Icon name="edit" size={15} />
                  Edit workout
                </button>
              )}
            </div>

            <div className="history-detail-list">
              {logs.map((log) => {
                const isExSkipped = Boolean(log.skipped) && log.sets.length === 0;
                const skippedCount = log.skippedSets ?? 0;
                const addedCount = log.addedSets ?? 0;
                const hasMeta = isExSkipped || skippedCount > 0 || addedCount > 0;

                return (
                  <article
                    className={`history-exercise-card ${isExSkipped ? "is-skipped-ex" : ""}`}
                    key={log.exerciseId}
                  >
                    <div className="history-exercise-head">
                      <h3>{log.name}</h3>
                      <span className="muted">
                        {isExSkipped
                          ? "Skipped"
                          : log.plannedSets
                          ? `${log.sets.length}/${log.plannedSets} sets`
                          : `${log.sets.length} ${log.sets.length === 1 ? "set" : "sets"}`}
                      </span>
                    </div>

                    {hasMeta && (
                      <div className="history-meta-tags">
                        {isExSkipped && (
                          <span className="history-tag is-skipped">Skipped exercise</span>
                        )}
                        {!isExSkipped && addedCount > 0 && (
                          <span className="history-tag is-added">
                            +{addedCount} extra {addedCount === 1 ? "set" : "sets"}
                          </span>
                        )}
                        {!isExSkipped && skippedCount > 0 && (
                          <span className="history-tag is-skipped">
                            {skippedCount} {skippedCount === 1 ? "set" : "sets"} skipped
                          </span>
                        )}
                      </div>
                    )}

                    {log.sets.length > 0 && (
                      <div className="history-sets-list">
                        {log.sets.map((set, idx) => (
                          <div className="history-set-row" key={`${log.exerciseId}-${idx}`}>
                            <span className="muted">Set {idx + 1}</span>
                            <strong>
                              {formatWeight(set.weight)} {log.unit === "plates" ? "plates" : "kg"} × {set.reps}
                            </strong>
                          </div>
                        ))}
                      </div>
                    )}

                    {log.note && (
                      <div className="history-note-box">
                        <Icon name="note" size={14} />
                        <span>{log.note}</span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}

        {onDeleteSession && (
          <button
            type="button"
            className="secondary-button full-button danger-text"
            onClick={() => setConfirmDeleteId(selectedSession.id)}
          >
            <Icon name="trash" size={16} /> Delete this session
          </button>
        )}

        {confirmDeleteId && (
          <div
            className="sheet-backdrop"
            role="presentation"
            onClick={() => setConfirmDeleteId(null)}
          >
            <div
              className="bottom-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="del-session-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sheet-handle" />
              <h2 id="del-session-title">Delete this session?</h2>
              <p className="muted">
                This will remove &ldquo;{selectedSession.workoutName}&rdquo; from{" "}
                {formatDate(selectedSession.date)} in your History. Your permanent last
                performance records are kept safe.
              </p>
              <div className="sheet-actions">
                <button
                  type="button"
                  className="secondary-button big-tap"
                  onClick={() => setConfirmDeleteId(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary-button danger-button big-tap"
                  onClick={() => {
                    const idToDelete = confirmDeleteId;
                    setConfirmDeleteId(null);
                    setSelectedId(null);
                    onDeleteSession(idToDelete);
                  }}
                >
                  Delete session
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="screen">
      <p className="eyebrow">LAST 21 DAYS</p>
      <h1>
        History<span className="brand-dot">.</span>
      </h1>
      <p className="muted">
        Completed sessions from the latest 21 calendar days. Older records clean up automatically.
      </p>

      {sorted.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Icon name="history" size={27} />
          </div>
          <h3>No sessions yet</h3>
          <p className="muted">
            Finish a workout to see your logged sets and notes here.
          </p>
        </div>
      ) : (
        <div className="exercise-list history-list">
          {sorted.map((session) => {
            const isSkipped = session.status === "skipped";
            const logs = Object.values(session.exerciseLogs ?? {});
            const totalSets = logs.reduce((sum, l) => sum + (l.sets?.length ?? 0), 0);
            const duration = isSkipped
              ? ""
              : formatDuration(session.startedAt, session.finishedAt);

            return (
              <button
                type="button"
                className={`exercise-item history-row ${isSkipped ? "is-skipped-row" : ""}`}
                key={session.id}
                onClick={() => setSelectedId(session.id)}
              >
                <div className="exercise-info">
                  <span className="history-title-line">
                    <strong>{session.workoutName}</strong>
                    {isSkipped && <span className="skipped-badge">SKIPPED</span>}
                  </span>
                  <span className="muted">
                    {formatDate(session.date)} ·{" "}
                    {isSkipped
                      ? "Skipped"
                      : `${logs.length} ${logs.length === 1 ? "exercise" : "exercises"} · ${totalSets} ${totalSets === 1 ? "set" : "sets"}${
                          duration ? ` · ${duration}` : ""
                        }`}
                  </span>
                </div>
                <span className="exercise-arrow">
                  <Icon name="chevronRight" size={18} />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
