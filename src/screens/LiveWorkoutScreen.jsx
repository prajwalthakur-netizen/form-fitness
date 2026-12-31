import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { ModalSheet } from "../components/ModalSheet.jsx";
import { getLatestExercisePerformance } from "../data/history.js";
import { formatDate, formatDuration } from "../utils/date.js";
import { evaluateSetRow, formatWeight } from "../utils/number.js";

function sanitizeWeightInput(raw) {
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

function sanitizeRepsInput(raw) {
  return String(raw).replace(/\D/g, "");
}

function isRowTouched(setItem) {
  return (
    String(setItem?.weight ?? "").trim() !== "" ||
    String(setItem?.reps ?? "").trim() !== ""
  );
}

function commitExerciseSets(exercise, markCompleted = false) {
  let completeCount = 0;
  const nextSets = exercise.sets.map((s) => {
    const res = evaluateSetRow(s);
    if (res.status === "complete") {
      completeCount += 1;
      return {
        ...s,
        weight: formatWeight(res.weight),
        reps: String(res.reps),
        saved: true,
        skipped: false,
        savedWeight: res.weight,
        savedReps: res.reps,
        editing: false,
      };
    }
    return {
      ...s,
      saved: false,
      savedWeight: null,
      savedReps: null,
      editing: false,
    };
  });

  return {
    ...exercise,
    completed: completeCount > 0 ? markCompleted || Boolean(exercise.completed) : false,
    sets: nextSets,
  };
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
  const [lastTimeExpanded, setLastTimeExpanded] = useState(false);
  const [incompleteAction, setIncompleteAction] = useState(null); // null | { kind: "next" | "finish", count: number }
  const [finishOpen, setFinishOpen] = useState(false);
  const [undoItem, setUndoItem] = useState(null); // { exerciseId, set, index }
  const weightRefs = useRef({});
  const repsRefs = useRef({});
  const undoTimerRef = useRef(null);

  const exercises = activeSession.exercises;
  const totalExercises = exercises.length;
  const currentIndex = Math.min(
    Math.max(0, activeSession.currentExerciseIndex ?? 0),
    Math.max(0, totalExercises - 1)
  );
  const currentExercise = exercises[currentIndex];

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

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
  const hasPrevious = prevSets.length > 0 || Boolean(previous?.note);
  const unit = currentExercise.unit === "plates" ? "plates" : "kg";
  const prevUnit = previous?.unit === "plates" ? "plates" : "kg";
  const isLastExercise = currentIndex === totalExercises - 1;
  const isEditingFinished = Boolean(activeSession.editingSessionId);
  const hasNote = (currentExercise.note ?? "").trim().length > 0;

  // Live totals across the entire workout for header & finish summary
  let totalPlannedRows = 0;
  let totalDoneSets = 0;
  let totalVolume = 0;
  let doneExercisesCount = 0;

  for (const ex of exercises) {
    let exDone = 0;
    totalPlannedRows += ex.sets.length;
    for (const s of ex.sets) {
      const res = evaluateSetRow(s);
      if (res.status === "complete") {
        exDone += 1;
        totalDoneSets += 1;
        if ((ex.unit ?? "kg") !== "plates") {
          totalVolume += res.weight * res.reps;
        }
      }
    }
    if (exDone > 0) doneExercisesCount += 1;
  }

  const currentEval = currentExercise.sets.map(evaluateSetRow);
  const currentCompleteCount = currentEval.filter((r) => r.status === "complete").length;
  const currentIncompleteCount = currentEval.filter((r) => r.status === "incomplete").length;
  const currentVolume = currentEval.reduce(
    (sum, r) => (r.status === "complete" ? sum + r.weight * r.reps : sum),
    0
  );
  const currentVolumeRounded = Math.round(currentVolume * 100) / 100;
  const totalVolumeRounded = Math.round(totalVolume * 100) / 100;

  function updateCurrentExercise(updater) {
    onUpdateSession((session) => ({
      ...session,
      exercises: session.exercises.map((ex, idx) =>
        idx === currentIndex ? updater(ex) : ex
      ),
    }));
  }

  function goToExercise(nextIndex, shouldCommitCurrent = false, movedPastWithNext = false) {
    if (nextIndex < 0 || nextIndex >= totalExercises) return;
    setLastTimeExpanded(false);
    onUpdateSession((session) => ({
      ...session,
      currentExerciseIndex: nextIndex,
      exercises: shouldCommitCurrent
        ? session.exercises.map((ex, idx) =>
            idx === currentIndex
              ? commitExerciseSets(ex, movedPastWithNext)
              : ex
          )
        : session.exercises,
    }));
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function handleChangeUnit(nextUnit) {
    if (nextUnit === unit) return;
    updateCurrentExercise((ex) => ({ ...ex, unit: nextUnit }));
    onChangeExerciseUnit?.(currentExercise.exerciseId, nextUnit);
  }

  function handleSetChange(setId, field, value) {
    const clean =
      field === "weight" ? sanitizeWeightInput(value) : sanitizeRepsInput(value);
    updateCurrentExercise((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => (s.id === setId ? { ...s, [field]: clean } : s)),
    }));
  }

  function handleLoadLastTime() {
    if (prevSets.length === 0) return;
    updateCurrentExercise((ex) => {
      const nextSets = ex.sets.map((s, idx) => {
        if (idx >= prevSets.length || isRowTouched(s)) return s;
        const p = prevSets[idx];
        return {
          ...s,
          weight: formatWeight(p.weight),
          reps: String(p.reps),
        };
      });

      if (prevSets.length > nextSets.length) {
        for (let i = nextSets.length; i < prevSets.length; i += 1) {
          const p = prevSets[i];
          nextSets.push({
            id: `set-${Date.now()}-${i + 1}`,
            weight: formatWeight(p.weight),
            reps: String(p.reps),
            saved: false,
            skipped: false,
            savedWeight: null,
            savedReps: null,
            editing: false,
          });
        }
      }

      return { ...ex, sets: nextSets };
    });
  }

  function handleFillSingleRow(setId, prevSet) {
    if (!prevSet) return;
    updateCurrentExercise((ex) => ({
      ...ex,
      sets: ex.sets.map((s) =>
        s.id === setId
          ? {
              ...s,
              weight: formatWeight(prevSet.weight),
              reps: String(prevSet.reps),
            }
          : s
      ),
    }));
  }

  function handleAddSet() {
    updateCurrentExercise((ex) => ({
      ...ex,
      sets: [
        ...ex.sets,
        {
          id: `set-${Date.now()}-${ex.sets.length + 1}`,
          weight: "",
          reps: "",
          saved: false,
          skipped: false,
          savedWeight: null,
          savedReps: null,
          editing: false,
        },
      ],
    }));
  }

  function handleRemoveSet(setItem, index) {
    if (currentExercise.sets.length <= 1) return;
    updateCurrentExercise((ex) => ({
      ...ex,
      sets: ex.sets.filter((s) => s.id !== setItem.id),
    }));
    setUndoItem({
      exerciseId: currentExercise.exerciseId,
      set: setItem,
      index,
    });
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoItem(null);
    }, 4000);
  }

  function handleUndoRemove() {
    if (!undoItem) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const { exerciseId, set, index } = undoItem;
    onUpdateSession((session) => ({
      ...session,
      exercises: session.exercises.map((ex) => {
        if (ex.exerciseId !== exerciseId) return ex;
        const copy = [...ex.sets];
        const insertAt = Math.min(Math.max(0, index), copy.length);
        copy.splice(insertAt, 0, set);
        return { ...ex, sets: copy };
      }),
    }));
    setUndoItem(null);
  }

  function proceedFromPrimary(bypassIncomplete = false) {
    if (!bypassIncomplete && currentIncompleteCount > 0) {
      setIncompleteAction({
        kind: isLastExercise ? "finish" : "next",
        count: currentIncompleteCount,
      });
      return;
    }

    if (isLastExercise) {
      onUpdateSession((session) => ({
        ...session,
        exercises: session.exercises.map((ex, idx) =>
          idx === currentIndex ? commitExerciseSets(ex, true) : ex
        ),
      }));
      setFinishOpen(true);
    } else {
      goToExercise(currentIndex + 1, true, true);
    }
  }

  function handleNoteChange(value) {
    updateCurrentExercise((ex) => ({ ...ex, note: value }));
  }

  const durationText =
    formatDuration(activeSession.startedAt, new Date().toISOString()) || "< 1 min";

  const recordLine =
    currentCompleteCount === 0
      ? "No complete sets yet"
      : `${currentCompleteCount} ${currentCompleteCount === 1 ? "set" : "sets"}${
          unit === "plates"
            ? ""
            : ` · ${Math.round(currentVolumeRounded).toLocaleString("en-IN")} kg`
        }`;

  return (
    <section className="screen live-screen live-compact">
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
          {totalDoneSets} of {totalPlannedRows} sets done
        </span>
      </div>

      <div className="live-progress-track" aria-hidden="true">
        <div
          className="live-progress-fill"
          style={{ width: `${((currentIndex + 1) / totalExercises) * 100}%` }}
        />
      </div>

      {totalExercises > 1 && (
        <div className="exercise-jump-row" role="tablist" aria-label="Jump to exercise">
          {exercises.map((ex, idx) => {
            const completeRows = ex.sets.filter(
              (s) => evaluateSetRow(s).status === "complete"
            ).length;
            const isCompletedChip = Boolean(ex.completed) && completeRows > 0;
            const isActive = idx === currentIndex;
            return (
              <button
                key={ex.exerciseId}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`${idx + 1}. ${ex.exerciseName}`}
                className={`jump-pill ${isActive ? "active" : ""} ${
                  isCompletedChip ? "done" : completeRows > 0 ? "partial" : ""
                }`}
                onClick={() => goToExercise(idx, true)}
              >
                {isCompletedChip ? <Icon name="check" size={13} /> : idx + 1}
              </button>
            );
          })}
        </div>
      )}

      <div className="live-exercise-stage live-slide-in" key={currentExercise.exerciseId}>
        <div className="live-exercise-header is-compact">
          <div className="live-exercise-title-row">
            <h1 className="live-ex-heading">{currentExercise.exerciseName}</h1>
            <div className="unit-toggle is-mini" role="group" aria-label="Weight unit">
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

          {hasPrevious && (
            <div className="last-time-bar">
              <button
                type="button"
                className="last-time-trigger"
                aria-expanded={lastTimeExpanded}
                onClick={() => setLastTimeExpanded((v) => !v)}
              >
                <span className="last-time-text">
                  Last time · {formatDate(previous.date)} · {prevSets.length}{" "}
                  {prevSets.length === 1 ? "set" : "sets"}
                </span>
                <Icon name={lastTimeExpanded ? "up" : "down"} size={14} />
              </button>
              {prevSets.length > 0 && (
                <button
                  type="button"
                  className="last-time-load-btn"
                  onClick={handleLoadLastTime}
                >
                  Load
                </button>
              )}
            </div>
          )}

          {hasPrevious && lastTimeExpanded && (
            <div className="last-time-expand">
              {prevSets.length > 0 && (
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
              )}
              {previous?.note && (
                <p className="last-time-note muted">{previous.note}</p>
              )}
            </div>
          )}
        </div>

        <div className="sets-stack">
          {currentExercise.sets.map((setItem, idx) => {
            const prevSet = prevSets[idx];
            const res = evaluateSetRow(setItem);

            return (
              <div
                key={setItem.id}
                className={`set-card ${res.status === "complete" ? "is-saved" : ""}`}
              >
                <div className="set-card-top">
                  <strong className="set-label">Set {idx + 1}</strong>
                  <div className="set-card-top-right">
                    {prevSet ? (
                      <button
                        type="button"
                        className="prev-label prev-fill-btn"
                        aria-label={`Fill set ${idx + 1} with ${formatWeight(prevSet.weight)} ${prevUnit} by ${prevSet.reps}`}
                        onClick={() => handleFillSingleRow(setItem.id, prevSet)}
                      >
                        Prev: {formatWeight(prevSet.weight)} {prevUnit} × {prevSet.reps}
                      </button>
                    ) : (
                      <span className="prev-label">No prev</span>
                    )}

                    {currentExercise.sets.length > 1 && (
                      <button
                        type="button"
                        className="set-remove-btn"
                        aria-label={`Remove set ${idx + 1}`}
                        onClick={() => handleRemoveSet(setItem, idx)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="set-input-grid is-two-col">
                  <label className="set-field">
                    <span>{unit}</span>
                    <input
                      ref={(el) => {
                        weightRefs.current[setItem.id] = el;
                      }}
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      autoComplete="off"
                      placeholder="0"
                      value={setItem.weight}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        handleSetChange(setItem.id, "weight", e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          repsRefs.current[setItem.id]?.focus();
                        }
                      }}
                      aria-label={`Set ${idx + 1} weight in ${unit}`}
                    />
                  </label>

                  <label className="set-field">
                    <span>reps</span>
                    <input
                      ref={(el) => {
                        repsRefs.current[setItem.id] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      enterKeyHint={idx < currentExercise.sets.length - 1 ? "next" : "done"}
                      autoComplete="off"
                      placeholder="0"
                      value={setItem.reps}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) =>
                        handleSetChange(setItem.id, "reps", e.target.value)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const next = currentExercise.sets[idx + 1];
                          if (next) {
                            weightRefs.current[next.id]?.focus();
                          } else {
                            e.currentTarget.blur();
                          }
                        }
                      }}
                      aria-label={`Set ${idx + 1} repetitions`}
                    />
                  </label>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            className="compact-add-set-row"
            onClick={handleAddSet}
          >
            <Icon name="plus" size={16} />
            <span>Add set</span>
          </button>
        </div>

        {undoItem && (
          <div className="undo-set-banner" role="status">
            <span>Set removed.</span>
            <button
              type="button"
              className="text-inline-btn"
              onClick={handleUndoRemove}
            >
              Undo
            </button>
          </div>
        )}
      </div>

      {/* Sticky bottom action bar */}
      <div className="live-sticky-bar">
        <span className="live-record-line">{recordLine}</span>
        <div className="live-sticky-actions">
          <button
            type="button"
            className="primary-button live-sticky-primary"
            onClick={() => proceedFromPrimary(false)}
          >
            {isLastExercise
              ? isEditingFinished
                ? "Save changes"
                : "Finish workout"
              : "Next exercise"}
            <Icon name={isLastExercise ? "check" : "chevronRight"} size={18} />
          </button>
        </div>
      </div>

      <ModalSheet
        open={noteOpen}
        onClose={() => setNoteOpen(false)}
        labelledBy="note-title"
      >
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
      </ModalSheet>

      <ModalSheet
        open={Boolean(incompleteAction)}
        onClose={() => setIncompleteAction(null)}
        labelledBy="incomplete-set-title"
      >
        <h2 id="incomplete-set-title">Incomplete sets</h2>
        <p className="muted">
          {incompleteAction?.count === 1
            ? "1 set is incomplete and won't be saved."
            : `${incompleteAction?.count ?? 0} sets are incomplete and won't be saved.`}
        </p>
        <div className="sheet-actions">
          <button
            type="button"
            className="secondary-button big-tap"
            onClick={() => setIncompleteAction(null)}
          >
            Go back
          </button>
          <button
            type="button"
            className="primary-button big-tap"
            onClick={() => {
              setIncompleteAction(null);
              proceedFromPrimary(true);
            }}
          >
            Continue
          </button>
        </div>
      </ModalSheet>

      <ModalSheet
        open={finishOpen}
        onClose={() => setFinishOpen(false)}
        labelledBy="finish-title"
      >
        <h2 id="finish-title">
          {totalDoneSets === 0
            ? "No sets recorded"
            : isEditingFinished
            ? "Save changes?"
            : "Finish workout?"}
        </h2>

        {totalDoneSets === 0 ? (
          <p className="muted">
            {isEditingFinished
              ? "Fill both weight and reps on at least one set, or cancel editing."
              : "A set counts only when both weight and reps are filled. Discard this session or keep going."}
          </p>
        ) : (
          <div className="finish-summary-grid">
            <div className="finish-summary-stat">
              <span className="progress-stat-label">Exercises</span>
              <strong>{doneExercisesCount}</strong>
            </div>
            <div className="finish-summary-stat">
              <span className="progress-stat-label">Sets</span>
              <strong>{totalDoneSets}</strong>
            </div>
            <div className="finish-summary-stat">
              <span className="progress-stat-label">Volume</span>
              <strong>{Math.round(totalVolumeRounded).toLocaleString("en-IN")} kg</strong>
            </div>
            <div className="finish-summary-stat">
              <span className="progress-stat-label">Duration</span>
              <strong>{durationText}</strong>
            </div>
          </div>
        )}

        <div className="sheet-actions">
          <button
            type="button"
            className="secondary-button big-tap"
            onClick={() => setFinishOpen(false)}
          >
            Keep going
          </button>
          {totalDoneSets === 0 ? (
            <button
              type="button"
              className="primary-button danger-button big-tap"
              onClick={() => {
                setFinishOpen(false);
                onDiscardSession();
              }}
            >
              {isEditingFinished ? "Cancel edit" : "Discard"}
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
              {isEditingFinished ? "Save" : "Finish"}
            </button>
          )}
        </div>
      </ModalSheet>
    </section>
  );
}
