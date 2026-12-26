import { useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { useBackHandler } from "../utils/backHandler.js";
import {
  formatDate,
  formatDaysAgo,
  formatLongDate,
  getWeekdayName,
} from "../utils/date.js";

export function TodayScreen({
  data,
  todayKey,
  todayIndex,
  overrideWorkoutId,
  onSelectOverride,
  onStartWorkout,
  onResumeWorkout,
  onEditSession,
  onDiscardActive,
  onSkipToday,
  onUndoSkipToday,
  onLoadStarter,
  onGoToHistory,
  onGoToPlan,
}) {
  const [expanded, setExpanded] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState("change"); // "change" | "train"
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);

  useBackHandler(pickerOpen, () => {
    setPickerOpen(false);
    return true;
  });
  useBackHandler(confirmSkip, () => {
    setConfirmSkip(false);
    return true;
  });
  useBackHandler(confirmDiscard, () => {
    setConfirmDiscard(false);
    return true;
  });

  const scheduledWorkoutId = data.schedule[todayIndex] ?? null;
  const effectiveWorkoutId =
    overrideWorkoutId !== undefined ? overrideWorkoutId : scheduledWorkoutId;
  const todayWorkout = effectiveWorkoutId
    ? data.workouts[effectiveWorkoutId]
    : null;

  const isRestDay = !todayWorkout;
  const exercises = (todayWorkout?.exerciseIds ?? [])
    .map((id) => data.exercises[id])
    .filter(Boolean);

  const activeSession = data.activeSession;
  const isStaleActive =
    activeSession && activeSession.date && activeSession.date < todayKey;
  const todayCompletedSession = todayWorkout
    ? (data.sessions ?? []).find(
        (s) =>
          s.date === todayKey &&
          s.status !== "skipped" &&
          s.workoutId === todayWorkout.id
      )
    : null;
  const todaySkippedSession =
    !todayCompletedSession && todayWorkout
      ? (data.sessions ?? []).find(
          (s) =>
            s.date === todayKey &&
            s.status === "skipped" &&
            s.workoutId === todayWorkout.id
        )
      : null;
  const savedInActive = activeSession
    ? activeSession.exercises.reduce(
        (sum, ex) => sum + ex.sets.filter((s) => s.saved).length,
        0
      )
    : 0;

  const allWorkouts = Object.values(data.workouts);
  const backupLabel = formatDaysAgo(data.settings?.lastBackupAt);
  const totalPlannedSets = exercises.reduce(
    (sum, ex) =>
      sum + (todayWorkout?.exerciseSets?.[ex.id] ?? ex.plannedSets ?? 3),
    0
  );

  function openPicker(mode) {
    setPickerMode(mode);
    setPickerOpen(true);
  }

  function handlePickWorkout(workoutId) {
    setPickerOpen(false);
    if (pickerMode === "train") {
      if (workoutId) {
        onStartWorkout(workoutId);
      }
      return;
    }
    onSelectOverride(workoutId);
  }

  return (
    <section className="screen">
      <div className="date-row">
        <div>
          <p className="eyebrow">YOUR TRAINING JOURNAL</p>
          <h1>
            Today<span className="brand-dot">.</span>
          </h1>
          <p className="muted">{formatLongDate()}</p>
        </div>
        <div className="day-badge">
          {getWeekdayName(todayIndex).slice(0, 3).toUpperCase()}
        </div>
      </div>

      {activeSession && isStaleActive && (
        <section className="resume-banner" aria-label="Unfinished workout">
          <div className="resume-banner-copy">
            <span className="eyebrow">
              UNFINISHED FROM {formatDate(activeSession.date).toUpperCase()}
            </span>
            <strong>{activeSession.workoutName}</strong>
            <p className="muted">
              {savedInActive} saved {savedInActive === 1 ? "set" : "sets"} ready to resume.
            </p>
          </div>
          <div className="resume-banner-actions">
            <button
              type="button"
              className="primary-button big-tap"
              onClick={onResumeWorkout}
            >
              Resume workout
              <Icon name="arrow" size={17} />
            </button>
            <button
              type="button"
              className="secondary-button danger-text"
              onClick={() => setConfirmDiscard(true)}
            >
              Discard
            </button>
          </div>
        </section>
      )}

      <section className="hero-card-wrap">
        {allWorkouts.length === 0 && onLoadStarter && (
          <section className="resume-banner starter-banner" aria-label="Starter split">
            <div className="resume-banner-copy">
              <span className="eyebrow">FIRST TIME SETUP</span>
              <strong>Start empty or load a starter split</strong>
              <p className="muted">
                Load an editable Push / Pull / Legs weekly split in one tap, or build your own in Plan.
              </p>
            </div>
            <div className="resume-banner-actions">
              <button
                type="button"
                className="primary-button big-tap"
                onClick={onLoadStarter}
              >
                <Icon name="plus" size={17} />
                Load Push / Pull / Legs
              </button>
              <button
                type="button"
                className="secondary-button big-tap"
                onClick={onGoToPlan}
              >
                Build manually
              </button>
            </div>
          </section>
        )}
      </section>

      <section
        className={`hero-card ${todaySkippedSession ? "is-skipped-card" : ""} ${
          todayCompletedSession ? "is-completed-card" : ""
        }`}
      >
        <div className="hero-top">
          <span className="status-pill">
            <span
              className={`status-dot ${
                todaySkippedSession
                  ? "skipped-dot"
                  : todayCompletedSession
                  ? "completed-dot"
                  : ""
              }`}
            />
            {todayCompletedSession
              ? "COMPLETED"
              : todaySkippedSession
              ? "WORKOUT SKIPPED"
              : activeSession && !isStaleActive
              ? "IN PROGRESS"
              : isRestDay
              ? "RECOVERY DAY"
              : "TODAY'S WORKOUT"}
          </span>
          <Icon name={todayCompletedSession ? "check" : "dumbbell"} size={24} />
        </div>

        <div className="hero-title">
          <p className="eyebrow">
            {todayCompletedSession
              ? todayWorkout?.name?.toUpperCase() || "WORKOUT DONE"
              : todaySkippedSession
              ? "RECORDED IN HISTORY"
              : overrideWorkoutId !== undefined && overrideWorkoutId !== scheduledWorkoutId
              ? "OVERRIDDEN FOR TODAY"
              : "YOUR PLAN"}
          </p>
          <h2>
            {todayCompletedSession
              ? "Today's workout is finished."
              : todayWorkout?.name ?? "Rest Day"}
          </h2>
          <p className="muted">
            {todayCompletedSession
              ? "Nice work! Your next scheduled workout unlocks automatically after midnight."
              : todaySkippedSession
              ? "Marked as skipped for today. Your previous weights are kept safe."
              : activeSession && !isStaleActive
              ? `${savedInActive} saved ${savedInActive === 1 ? "set" : "sets"} · Progress auto-saved.`
              : isRestDay
              ? "Recover, recharge, and come back stronger."
              : `${exercises.length} ${exercises.length === 1 ? "exercise" : "exercises"} · Ready when you are.`}
          </p>
        </div>

        <div className="hero-divider" />

        <div className="hero-bottom organized">
          {todayCompletedSession ? (
            <button
              type="button"
              className="primary-button big-tap hero-primary-cta"
              onClick={() => onEditSession(todayCompletedSession)}
            >
              <Icon name="edit" size={16} />
              Edit workout
            </button>
          ) : todaySkippedSession ? (
            <button
              type="button"
              className="secondary-button big-tap hero-primary-cta"
              onClick={() => onUndoSkipToday(todaySkippedSession.id)}
            >
              Undo skip
            </button>
          ) : activeSession && !isStaleActive ? (
            <button
              type="button"
              className="primary-button big-tap hero-primary-cta"
              onClick={onResumeWorkout}
            >
              Resume workout
              <Icon name="arrow" size={18} />
            </button>
          ) : isRestDay ? (
            <button
              type="button"
              className="secondary-button big-tap hero-primary-cta"
              onClick={() => openPicker("train")}
            >
              Train anyway
              <Icon name="arrow" size={17} />
            </button>
          ) : (
            <button
              type="button"
              className="primary-button big-tap hero-primary-cta"
              disabled={exercises.length === 0}
              onClick={() => onStartWorkout(todayWorkout.id)}
            >
              Start workout
              <Icon name="arrow" size={18} />
            </button>
          )}

          <div className="hero-secondary-row">
            <button
              type="button"
              className="hero-chip-action"
              onClick={() => openPicker("change")}
            >
              <Icon name="swap" size={14} />
              Change workout
            </button>
            {!isRestDay && !todaySkippedSession && !todayCompletedSession && (
              <button
                type="button"
                className="hero-chip-action is-skip"
                onClick={() => setConfirmSkip(true)}
              >
                <Icon name="skip" size={14} />
                Skip today
              </button>
            )}
            {todayCompletedSession && (
              <>
                <button
                  type="button"
                  className="hero-chip-action"
                  onClick={onGoToHistory}
                >
                  <Icon name="history" size={14} />
                  History
                </button>
                <button
                  type="button"
                  className="hero-chip-action"
                  onClick={() => onStartWorkout(todayWorkout.id)}
                >
                  <Icon name="plus" size={14} />
                  Do again
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {!isRestDay && (
        <section className="section-block">
          <div className="section-heading">
            <div>
              <p className="eyebrow">THE GAME PLAN</p>
              <h2>
                {exercises.length} {exercises.length === 1 ? "exercise" : "exercises"}
                {exercises.length > 0 && (
                  <span className="heading-meta"> · {totalPlannedSets} sets</span>
                )}
              </h2>
            </div>
            <button
              type="button"
              className="inline-action-button edit-plan-link"
              onClick={onGoToPlan}
            >
              <Icon name="edit" size={14} />
              Edit plan
            </button>
          </div>

          {exercises.length === 0 ? (
            <div className="empty-state compact-empty">
              <p className="muted">No exercises in this workout yet.</p>
              <button
                type="button"
                className="secondary-button"
                onClick={onGoToPlan}
              >
                Open Plan
              </button>
            </div>
          ) : (
            <>
              <div className="exercise-list">
                {exercises
                  .slice(0, expanded ? undefined : 5)
                  .map((exercise, index) => {
                    const plannedSets =
                      todayWorkout?.exerciseSets?.[exercise.id] ??
                      exercise.plannedSets ??
                      3;
                    return (
                      <div className="exercise-item" key={exercise.id}>
                        <span className="exercise-number">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div className="exercise-info">
                          <strong>{exercise.name}</strong>
                          <span className="muted">
                            {plannedSets} planned{" "}
                            {plannedSets === 1 ? "set" : "sets"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {exercises.length > 5 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded
                    ? "Show less"
                    : `Show ${exercises.length - 5} more`}
                </button>
              )}
            </>
          )}
        </section>
      )}

      <div className="backup-footer-card">
        <span className="muted">Last backup</span>
        <strong>{backupLabel}</strong>
      </div>

      {pickerOpen && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="picker-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <div className="sheet-header">
              <div>
                <p className="eyebrow">
                  {pickerMode === "train" ? "TRAIN ANYWAY" : "TODAY ONLY"}
                </p>
                <h2 id="picker-title">
                  {pickerMode === "train"
                    ? "Pick a workout to start"
                    : "Change today's workout"}
                </h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close picker"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <p className="muted sheet-subtitle">
              {pickerMode === "train"
                ? "Your weekly split stays unchanged."
                : "Overrides today only. Your weekly split stays the same."}
            </p>

            <div className="picker-list">
              {pickerMode === "change" && (
                <button
                  type="button"
                  className={`picker-option ${effectiveWorkoutId === null ? "selected" : ""}`}
                  onClick={() => handlePickWorkout(null)}
                >
                  <span>
                    <strong>Rest Day</strong>
                    <span className="muted">Take today off</span>
                  </span>
                  {effectiveWorkoutId === null && <Icon name="check" size={18} />}
                </button>
              )}

              {allWorkouts.map((workout) => {
                const count = workout.exerciseIds.filter(
                  (id) => data.exercises[id]
                ).length;
                const isCurrent =
                  pickerMode === "change" && effectiveWorkoutId === workout.id;

                return (
                  <button
                    key={workout.id}
                    type="button"
                    className={`picker-option ${isCurrent ? "selected" : ""}`}
                    onClick={() => handlePickWorkout(workout.id)}
                  >
                    <span>
                      <strong>{workout.name || "Untitled workout"}</strong>
                      <span className="muted">
                        {count} {count === 1 ? "exercise" : "exercises"}
                      </span>
                    </span>
                    {isCurrent ? (
                      <Icon name="check" size={18} />
                    ) : (
                      <Icon name="arrow" size={17} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {confirmSkip && todayWorkout && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setConfirmSkip(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="skip-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <h2 id="skip-title">Skip today&apos;s workout?</h2>
            <p className="muted">
              &ldquo;{todayWorkout.name}&rdquo; will be recorded as{" "}
              <strong>Skipped</strong> in your History. Your previous weights and reps
              won&apos;t be changed.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="secondary-button big-tap"
                onClick={() => setConfirmSkip(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button big-tap"
                onClick={() => {
                  setConfirmSkip(false);
                  onSkipToday(todayWorkout);
                }}
              >
                Skip workout
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDiscard && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setConfirmDiscard(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="discard-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <h2 id="discard-title">Discard unfinished workout?</h2>
            <p className="muted">
              This will delete your draft from {formatDate(activeSession?.date)}.
              Completed workouts in History are unaffected.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="secondary-button big-tap"
                onClick={() => setConfirmDiscard(false)}
              >
                Keep draft
              </button>
              <button
                type="button"
                className="primary-button danger-button big-tap"
                onClick={() => {
                  setConfirmDiscard(false);
                  onDiscardActive();
                }}
              >
                Discard workout
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
