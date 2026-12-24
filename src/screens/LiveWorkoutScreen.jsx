import { useRef, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { getLatestExercisePerformance } from "../data/history.js";
import { useBackHandler } from "../utils/backHandler.js";
import { formatDate } from "../utils/date.js";
import { formatWeight, parseReps, parseWeight } from "../utils/number.js";

function sanitizeWeightInput(raw) {
  // Convert comma to dot and strip invalid chars; allow up to 2 decimal places while typing
  const replaced = String(raw).replace(",", ".");
  const cleaned = replaced.replace(/[^\d.]/g, "");
  const parts = cleaned.split(".");
  if (parts.length > 2) {
    return `${parts[0]}.${parts.slice(1).join("").slice(0, 2)}`;
  }
  if (parts.length === 2) {
    return `${parts[0]}.${parts[1].slice(0, 2)}`;
  }
  return cleaned;
}

function scrollIntoViewDelayed(element) {
  window.setTimeout(() => {
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 260);
}

function sanitizeRepsInput(raw) {
  return String(raw).replace(/\D/g, "");
}

export function LiveWorkoutScreen({
  data,
  activeSession,
  onUpdateSession,
  onChangeExerciseUnit,
  onFinishSession,
  onDiscardSession,
  onExitToToday,
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [confirmRemoveSet, setConfirmRemoveSet] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [poppedSetId, setPoppedSetId] = useState(null);
  const rowRefs = useRef({});

  useBackHandler(noteOpen, () => {
    setNoteOpen(false);
    return true;
  });
  useBackHandler(finishOpen, () => {
    setFinishOpen(false);
    return true;
  });
  useBackHandler(confirmRemoveSet, () => {
    setConfirmRemoveSet(false);
    return true;
  });

  const exercises = activeSession.exercises;
  const totalExercises = exercises.length;
  const currentIndex = Math.min(
    Math.max(0, activeSession.currentExerciseIndex ?? 0),
    Math.max(0, totalExercises - 1)
  );
  const currentExercise = exercises[currentIndex];

  if (!currentExercise) {
    return (
      <section className="screen live-screen">
        <button type="button" className="back-button" onClick={onExitToToday}>
          <Icon name="back" size={19} /> Back to Today
        </button>
        <div className="empty-state">
          <h3>No exercises in this workout</h3>
          <p className="muted">Add exercises in Plan before starting.</p>
        </div>
      </section>
    );
  }

  const previous = getLatestExercisePerformance(data, currentExercise.exerciseId);
  const prevSets = previous?.sets ?? [];
  const unit = currentExercise.unit === "plates" ? "plates" : "kg";
  const prevUnit = previous?.unit === "plates" ? "plates" : "kg";
  const totalSavedSets = exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.saved).length,
    0
  );

  function handleChangeUnit(nextUnit) {
    if (nextUnit === unit) return;
    setErrorMsg("");
    updateCurrentExercise((ex) => ({
      ...ex,
      unit: nextUnit,
    }));
    if (onChangeExerciseUnit) {
      onChangeExerciseUnit(currentExercise.exerciseId, nextUnit);
    }
  }

  function updateCurrentExercise(updater) {
    onUpdateSession((session) => ({
      ...session,
      exercises: session.exercises.map((ex, idx) =>
        idx === currentIndex ? updater(ex) : ex
      ),
    }));
  }

  function goToExercise(nextIndex) {
    if (nextIndex < 0 || nextIndex >= totalExercises) return;
    setErrorMsg("");
    onUpdateSession((session) => ({
      ...session,
      currentExerciseIndex: nextIndex,
    }));
  }

  function handleSetChange(setId, field, value) {
    const clean =
      field === "weight" ? sanitizeWeightInput(value) : sanitizeRepsInput(value);
    setErrorMsg("");
    updateCurrentExercise((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => (s.id === setId ? { ...s, [field]: clean } : s)),
    }));
  }

  function handleSaveSet(setItem, setIdx) {
    const weight = parseWeight(setItem.weight);
    const reps = parseReps(setItem.reps);

    if (weight === null) {
      setErrorMsg(
        `Set ${setIdx + 1}: enter a valid value in ${unit} (e.g. ${
          unit === "plates" ? "4 or 4.5" : "10.5 or 0"
        }).`
      );
      return;
    }
    if (reps === null || reps < 1) {
      setErrorMsg(`Set ${setIdx + 1}: enter reps as a whole number (at least 1).`);
      return;
    }

    setErrorMsg("");
    setPoppedSetId(setItem.id);
    window.setTimeout(() => {
      setPoppedSetId((prev) => (prev === setItem.id ? null : prev));
    }, 360);

    updateCurrentExercise((ex) => ({
      ...ex,
      skipped: false,
      sets: ex.sets.map((s) =>
        s.id === setItem.id
          ? {
              ...s,
              weight: formatWeight(weight),
              reps: String(reps),
              saved: true,
              skipped: false,
              savedWeight: weight,
              savedReps: reps,
              editing: false,
            }
          : s
      ),
    }));

    // Scroll focus to the next pending set
    const nextPending = currentExercise.sets.find(
      (s, idx) => idx > setIdx && !s.saved && !s.skipped
    );
    if (nextPending) {
      window.setTimeout(() => {
        const el = rowRefs.current[nextPending.id];
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }, 120);
    }
  }

  function handleEditSet(setId) {
    setErrorMsg("");
    updateCurrentExercise((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => (s.id === setId ? { ...s, editing: true } : s)),
    }));
  }

  function handleToggleSkipSet(setId) {
    setErrorMsg("");
    updateCurrentExercise((ex) => ({
      ...ex,
      sets: ex.sets.map((s) =>
        s.id === setId && !s.saved ? { ...s, skipped: !s.skipped } : s
      ),
    }));
  }

  function handleAddSet() {
    updateCurrentExercise((ex) => {
      const last = ex.sets[ex.sets.length - 1];
      const newSet = {
        id: `set-${Date.now()}-${ex.sets.length + 1}`,
        weight: last ? last.weight : "",
        reps: last ? last.reps : "",
        saved: false,
        skipped: false,
        savedWeight: null,
        savedReps: null,
        editing: false,
      };
      return {
        ...ex,
        skipped: false,
        sets: [...ex.sets, newSet],
      };
    });
  }

  function handleRemovePendingSet() {
    updateCurrentExercise((ex) => {
      const lastPendingIndex = [...ex.sets]
        .map((s, idx) => (!s.saved ? idx : -1))
        .filter((idx) => idx >= 0)
        .pop();

      if (lastPendingIndex === undefined || ex.sets.length <= 1) return ex;
      return {
        ...ex,
        sets: ex.sets.filter((_, idx) => idx !== lastPendingIndex),
      };
    });
  }

  function handleToggleSkipExercise() {
    const nextSkipped = !currentExercise.skipped;
    updateCurrentExercise((ex) => ({
      ...ex,
      skipped: nextSkipped,
    }));
    if (nextSkipped && currentIndex < totalExercises - 1) {
      window.setTimeout(() => goToExercise(currentIndex + 1), 160);
    }
  }

  function handleNoteChange(value) {
    updateCurrentExercise((ex) => ({
      ...ex,
      note: value,
    }));
  }

  const hasPendingRemovable =
    currentExercise.sets.length > 1 &&
    currentExercise.sets.some((s) => !s.saved);

  const isEditingFinished = Boolean(activeSession.editingSessionId);
  const hasNote = currentExercise.note.trim().length > 0;
  const savedCountForExercise = currentExercise.sets.filter((s) => s.saved).length;

  return (
    <section className="screen live-screen">
      <div className="live-topbar">
        <button
          type="button"
          className="back-button live-back"
          onClick={onExitToToday}
        >
          <Icon name="back" size={18} />
          {isEditingFinished ? "Cancel" : "Today"}
        </button>
        <span className="live-workout-tag">
          {isEditingFinished
            ? `Editing · ${activeSession.workoutName}`
            : activeSession.workoutName}
        </span>
        <button
          type="button"
          className={`icon-button note-trigger ${hasNote ? "has-note" : ""}`}
          onClick={() => setNoteOpen(true)}
          aria-label="Exercise notes"
        >
          <Icon name="note" size={19} />
          {hasNote && <span className="note-dot" />}
        </button>
      </div>

      <div className="live-progress-row">
        <span className="eyebrow">
          EXERCISE {currentIndex + 1} OF {totalExercises}
        </span>
        <span className="live-saved-pill">
          {totalSavedSets} saved {totalSavedSets === 1 ? "set" : "sets"}
        </span>
      </div>

      <div className="live-progress-track" aria-hidden="true">
        <div
          className="live-progress-fill"
          style={{ width: `${((currentIndex + 1) / totalExercises) * 100}%` }}
        />
      </div>

      {/* Quick jump pills for exercises */}
      {totalExercises > 1 && (
        <div className="exercise-jump-row" role="tablist" aria-label="Jump to exercise">
          {exercises.map((ex, idx) => {
            const doneCount = ex.sets.filter((s) => s.saved).length;
            const isAllDone = ex.sets.length > 0 && doneCount === ex.sets.length;
            const isActive = idx === currentIndex;
            return (
              <button
                key={ex.exerciseId}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`${idx + 1}. ${ex.exerciseName}`}
                className={`jump-pill ${isActive ? "active" : ""} ${
                  isAllDone ? "done" : doneCount > 0 ? "partial" : ""
                } ${ex.skipped ? "skipped" : ""}`}
                onClick={() => goToExercise(idx)}
              >
                {isAllDone ? <Icon name="check" size={13} /> : idx + 1}
              </button>
            );
          })}
        </div>
      )}

      <div className="live-exercise-header">
        <div className="live-exercise-title-row">
          <h1 className={currentExercise.skipped ? "skipped-title" : ""}>
            {currentExercise.exerciseName}
          </h1>
          <div className="unit-toggle" role="group" aria-label="Weight unit">
            <button
              type="button"
              className={unit === "kg" ? "active" : ""}
              aria-pressed={unit === "kg"}
              onClick={() => handleChangeUnit("kg")}
            >
              kg
            </button>
            <button
              type="button"
              className={unit === "plates" ? "active" : ""}
              aria-pressed={unit === "plates"}
              onClick={() => handleChangeUnit("plates")}
            >
              plates
            </button>
          </div>
        </div>
        <p className="muted">
          {previous
            ? `Last logged ${formatDate(previous.date)}${
                previous.workoutName ? ` · ${previous.workoutName}` : ""
              }`
            : "First time logging this exercise"}
          {savedCountForExercise > 0 &&
            ` · ${savedCountForExercise}/${currentExercise.sets.length} done`}
        </p>
      </div>

      {/* Previous Session summary card for progressive overload */}
      {prevSets.length > 0 && (
        <div className="previous-card" aria-label="Previous workout performance">
          <div className="previous-card-head">
            <span className="eyebrow">PREVIOUS PERFORMANCE</span>
            <span className="previous-date">
              {formatDate(previous.date)}
              {previous.workoutName ? ` · ${previous.workoutName}` : ""}
            </span>
          </div>
          <div className="previous-sets-chips">
            {prevSets.map((ps, i) => (
              <span className="prev-set-chip" key={`prev-chip-${i}`}>
                <span className="prev-chip-idx">S{i + 1}</span>
                <strong>
                  {formatWeight(ps.weight)} {prevUnit} × {ps.reps}
                </strong>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="live-nav-row">
        <button
          type="button"
          className="secondary-button live-nav-btn"
          disabled={currentIndex === 0}
          onClick={() => goToExercise(currentIndex - 1)}
        >
          <Icon name="chevronLeft" size={18} />
          Prev
        </button>
        <button
          type="button"
          className="secondary-button live-nav-btn"
          disabled={currentIndex === totalExercises - 1}
          onClick={() => goToExercise(currentIndex + 1)}
        >
          Next
          <Icon name="chevronRight" size={18} />
        </button>
      </div>

      {currentExercise.skipped && (
        <div className="skipped-banner">
          <span>Exercise skipped for this session.</span>
          <button
            type="button"
            className="text-inline-btn"
            onClick={handleToggleSkipExercise}
          >
            Undo
          </button>
        </div>
      )}

      {errorMsg && (
        <p className="live-error" role="alert">
          {errorMsg}
        </p>
      )}

      <div className="sets-stack">
        {currentExercise.sets.map((setItem, idx) => {
          const prevSet = prevSets[idx];
          const isLockedSaved = setItem.saved && !setItem.editing;
          const isPopping = poppedSetId === setItem.id;

          return (
            <div
              key={setItem.id}
              ref={(el) => {
                rowRefs.current[setItem.id] = el;
              }}
              className={`set-card ${setItem.saved ? "is-saved" : ""} ${
                setItem.skipped ? "is-skipped" : ""
              } ${isPopping ? "just-saved" : ""}`}
            >
              <div className="set-card-top">
                <strong className="set-label">Set {idx + 1}</strong>
                <span className="prev-label">
                  {prevSet
                    ? `Prev: ${formatWeight(prevSet.weight)} ${prevUnit} × ${prevSet.reps}`
                    : "No prev"}
                </span>
              </div>

              {isLockedSaved ? (
                <div className="set-saved-row">
                  <div className="set-saved-values">
                    <strong>
                      {formatWeight(setItem.savedWeight)} {unit}
                    </strong>
                    <span className="muted">×</span>
                    <strong>{setItem.savedReps} reps</strong>
                  </div>
                  <button
                    type="button"
                    className="saved-chip-btn"
                    onClick={() => handleEditSet(setItem.id)}
                  >
                    <Icon name="check" size={16} />
                    Saved · Edit
                  </button>
                </div>
              ) : (
                <div className="set-input-grid">
                  <label className="set-field">
                    <span>{unit}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0"
                      value={setItem.weight}
                      onFocus={(e) => {
                        e.target.select();
                        scrollIntoViewDelayed(e.currentTarget.closest(".set-card"));
                      }}
                      onChange={(e) =>
                        handleSetChange(setItem.id, "weight", e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveSet(setItem, idx);
                      }}
                      aria-label={`Set ${idx + 1} weight in ${unit}`}
                    />
                  </label>

                  <label className="set-field">
                    <span>reps</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="0"
                      value={setItem.reps}
                      onFocus={(e) => {
                        e.target.select();
                        scrollIntoViewDelayed(e.currentTarget.closest(".set-card"));
                      }}
                      onChange={(e) =>
                        handleSetChange(setItem.id, "reps", e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveSet(setItem, idx);
                      }}
                      aria-label={`Set ${idx + 1} repetitions`}
                    />
                  </label>

                  <button
                    type="button"
                    className="save-set-btn"
                    onClick={() => handleSaveSet(setItem, idx)}
                  >
                    <Icon name="check" size={18} />
                    {setItem.editing ? "Update" : "Save"}
                  </button>
                </div>
              )}

              {!setItem.saved && (
                <div className="set-card-footer">
                  <button
                    type="button"
                    className="text-inline-btn muted-btn"
                    onClick={() => handleToggleSkipSet(setItem.id)}
                  >
                    {setItem.skipped ? "Restore set" : "Skip set"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="live-tools-row">
        <button
          type="button"
          className="secondary-button tool-btn"
          onClick={handleAddSet}
        >
          <Icon name="plus" size={17} />
          Add set
        </button>
        <button
          type="button"
          className="secondary-button tool-btn"
          disabled={!hasPendingRemovable}
          onClick={() => setConfirmRemoveSet(true)}
        >
          <Icon name="minus" size={17} />
          Remove set
        </button>
        <button
          type="button"
          className="secondary-button tool-btn"
          onClick={handleToggleSkipExercise}
        >
          <Icon name="skip" size={16} />
          {currentExercise.skipped ? "Unskip" : "Skip"}
        </button>
      </div>

      <button
        type="button"
        className="primary-button full-button finish-btn"
        onClick={() => setFinishOpen(true)}
      >
        {isEditingFinished ? "Save changes" : "Finish workout"}
        <Icon name="check" size={19} />
      </button>

      {noteOpen && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setNoteOpen(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="note-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <div className="sheet-header">
              <div>
                <p className="eyebrow">EXERCISE NOTE</p>
                <h2 id="note-title">{currentExercise.exerciseName}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setNoteOpen(false)}
                aria-label="Close notes"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {previous?.note && (
              <div className="prev-note-box">
                <span className="eyebrow">
                  LAST NOTE · {formatDate(previous.date).toUpperCase()}
                </span>
                <p>{previous.note}</p>
              </div>
            )}

            <label className="field-label" htmlFor="exercise-note-input">
              Today&apos;s note
            </label>
            <textarea
              id="exercise-note-input"
              className="plan-input note-textarea"
              rows={4}
              maxLength={400}
              value={currentExercise.note}
              onChange={(e) => handleNoteChange(e.target.value)}
              placeholder="Form cues, tempo, seat height, how it felt..."
            />

            <button
              type="button"
              className="primary-button full-button big-tap"
              onClick={() => setNoteOpen(false)}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {confirmRemoveSet && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setConfirmRemoveSet(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-set-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <h2 id="remove-set-title">Remove last pending set?</h2>
            <p className="muted">
              Are you sure you want to remove the last unsaved set from{" "}
              <strong>{currentExercise.exerciseName}</strong>?
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="secondary-button big-tap"
                onClick={() => setConfirmRemoveSet(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button danger-button big-tap"
                onClick={() => {
                  setConfirmRemoveSet(false);
                  handleRemovePendingSet();
                }}
              >
                Remove set
              </button>
            </div>
          </div>
        </div>
      )}

      {finishOpen && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setFinishOpen(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <h2 id="finish-title">
              {totalSavedSets === 0
                ? "No sets saved yet"
                : isEditingFinished
                ? "Save workout changes?"
                : "Finish workout?"}
            </h2>
            <p className="muted">
              {totalSavedSets === 0
                ? isEditingFinished
                  ? "Keep at least one saved set, or cancel editing to keep your original record."
                  : "Only saved sets are recorded. Discard this empty session or keep logging."
                : isEditingFinished
                ? `Updates your existing record with ${totalSavedSets} ${
                    totalSavedSets === 1 ? "set" : "sets"
                  } without creating a duplicate.`
                : `You saved ${totalSavedSets} ${
                    totalSavedSets === 1 ? "set" : "sets"
                  }. Unsaved pre-filled sets will not be recorded.`}
            </p>

            <div className="sheet-actions">
              <button
                type="button"
                className="secondary-button big-tap"
                onClick={() => setFinishOpen(false)}
              >
                Keep logging
              </button>
              {totalSavedSets === 0 ? (
                <button
                  type="button"
                  className="primary-button danger-button big-tap"
                  onClick={() => {
                    setFinishOpen(false);
                    onDiscardSession();
                  }}
                >
                  {isEditingFinished ? "Cancel edit" : "Discard session"}
                </button>
              ) : (
                <button
                  type="button"
                  className="primary-button big-tap"
                  onClick={() => {
                    setFinishOpen(false);
                    onFinishSession();
                  }}
                >
                  {isEditingFinished ? "Save changes" : "Save & finish"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
