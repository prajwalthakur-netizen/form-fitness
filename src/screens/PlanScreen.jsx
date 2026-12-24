import { useState } from "react";
import { Icon } from "../components/Icons.jsx";
import { useBackHandler } from "../utils/backHandler.js";
import { getWeekdayIndex, getWeekdayName } from "../utils/date.js";

const WEEKDAYS = Array.from({ length: 7 }, (_, i) => getWeekdayName(i));

function getWorkoutExerciseSets(workout, exercise) {
  return workout?.exerciseSets?.[exercise.id] ?? exercise?.plannedSets ?? 3;
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function findMatchingHistoryId(lastPerformance, name) {
  const target = name.trim().toLowerCase();
  const match = Object.values(lastPerformance ?? {}).find(
    (rec) => rec?.exerciseId && rec?.name?.trim().toLowerCase() === target
  );
  return match?.exerciseId ?? null;
}

function scrollInputIntoView(element) {
  window.setTimeout(() => {
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 260);
}

export function PlanScreen({ data, updateData, onLoadStarter }) {
  const todayIndex = getWeekdayIndex();
  const [section, setSection] = useState("schedule"); // "schedule" | "exercises"
  const [editingDay, setEditingDay] = useState(null); // null = weekly overview, 0..6 = day editor

  // Library state
  const [librarySearch, setLibrarySearch] = useState("");
  const [newLibExerciseName, setNewLibExerciseName] = useState("");
  const [editingLibId, setEditingLibId] = useState(null);
  const [editingLibName, setEditingLibName] = useState("");
  const [confirmDeleteLibId, setConfirmDeleteLibId] = useState(null);

  // Workout editor state
  const [workoutSearch, setWorkoutSearch] = useState("");
  const [pickerSets, setPickerSets] = useState(3);
  const [editingExerciseId, setEditingExerciseId] = useState(null);
  const [editingExerciseName, setEditingExerciseName] = useState("");
  const [newWorkoutName, setNewWorkoutName] = useState("");
  const [creatingWorkout, setCreatingWorkout] = useState(false);
  const [confirmDeleteWorkout, setConfirmDeleteWorkout] = useState(false);
  const [confirmRemoveExId, setConfirmRemoveExId] = useState(null);

  const [notice, setNotice] = useState({ type: "", text: "" });

  // Back button hierarchy inside Plan: sheets -> rename -> day editor -> exercises tab
  useBackHandler(section === "exercises", () => {
    setSection("schedule");
    setEditingLibId(null);
    setConfirmDeleteLibId(null);
    setNotice({ type: "", text: "" });
    return true;
  });
  useBackHandler(editingDay !== null, () => {
    setEditingDay(null);
    setEditingExerciseId(null);
    setCreatingWorkout(false);
    setConfirmDeleteWorkout(false);
    setWorkoutSearch("");
    setNotice({ type: "", text: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
    return true;
  });
  useBackHandler(Boolean(editingExerciseId), () => {
    setEditingExerciseId(null);
    return true;
  });
  useBackHandler(Boolean(editingLibId), () => {
    setEditingLibId(null);
    return true;
  });
  useBackHandler(confirmDeleteWorkout, () => {
    setConfirmDeleteWorkout(false);
    return true;
  });
  useBackHandler(Boolean(confirmDeleteLibId), () => {
    setConfirmDeleteLibId(null);
    return true;
  });
  useBackHandler(Boolean(confirmRemoveExId), () => {
    setConfirmRemoveExId(null);
    return true;
  });

  function showNotice(text, type = "success") {
    setNotice({ type, text });
  }

  function openDayEditor(dayIndex) {
    setEditingDay(dayIndex);
    setEditingExerciseId(null);
    setEditingExerciseName("");
    setCreatingWorkout(false);
    setNewWorkoutName("");
    setConfirmDeleteWorkout(false);
    setWorkoutSearch("");
    setPickerSets(3);
    setNotice({ type: "", text: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeDayEditor() {
    setEditingDay(null);
    setEditingExerciseId(null);
    setCreatingWorkout(false);
    setConfirmDeleteWorkout(false);
    setWorkoutSearch("");
    setNotice({ type: "", text: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchSection(nextSection) {
    setSection(nextSection);
    setEditingDay(null);
    setEditingLibId(null);
    setConfirmDeleteLibId(null);
    setNotice({ type: "", text: "" });
  }

  // ---- Exercise Library handlers ----
  const allExercises = Object.values(data.exercises).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const filteredLibrary = allExercises.filter((ex) =>
    ex.name.toLowerCase().includes(librarySearch.trim().toLowerCase())
  );

  function handleAddToLibrary(event) {
    event.preventDefault();
    const name = newLibExerciseName.trim();
    if (!name) {
      showNotice("Enter an exercise name first.", "error");
      return;
    }

    const exists = allExercises.find(
      (ex) => ex.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      showNotice(`"${exists.name}" is already in your exercise list.`, "error");
      return;
    }

    const reusedId = findMatchingHistoryId(data.lastPerformance, name);
    const id = reusedId || createId("ex");
    updateData((current) => ({
      ...current,
      exercises: {
        ...current.exercises,
        [id]: {
          id,
          name,
          unit: current.lastPerformance?.[id]?.unit ?? "kg",
        },
      },
    }));
    setNewLibExerciseName("");
    showNotice(
      reusedId
        ? `Restored "${name}" with its previous workout records.`
        : `Added "${name}" to your exercises.`
    );
  }

  function saveRenameLibraryExercise(exerciseId) {
    const trimmed = editingLibName.trim();
    if (!trimmed) {
      showNotice("Exercise name cannot be empty.", "error");
      return;
    }

    const duplicate = allExercises.find(
      (ex) =>
        ex.id !== exerciseId &&
        ex.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      showNotice(`"${duplicate.name}" already exists.`, "error");
      return;
    }

    updateData((current) => ({
      ...current,
      exercises: {
        ...current.exercises,
        [exerciseId]: {
          ...current.exercises[exerciseId],
          name: trimmed,
        },
      },
    }));
    setEditingLibId(null);
    setEditingLibName("");
    showNotice(`Renamed to "${trimmed}". History stays linked.`);
  }

  function handleDeleteLibraryExercise(exerciseId) {
    const target = data.exercises[exerciseId];
    updateData((current) => {
      const exercises = { ...current.exercises };
      delete exercises[exerciseId];

      const workouts = Object.fromEntries(
        Object.entries(current.workouts).map(([wId, w]) => {
          const nextIds = w.exerciseIds.filter((id) => id !== exerciseId);
          const nextSets = { ...(w.exerciseSets ?? {}) };
          delete nextSets[exerciseId];
          return [wId, { ...w, exerciseIds: nextIds, exerciseSets: nextSets }];
        })
      );

      return { ...current, exercises, workouts };
    });
    setConfirmDeleteLibId(null);
    showNotice(`Deleted "${target?.name || "Exercise"}" from library.`);
  }

  // ---- Top segmented switcher (hidden inside day drill-in) ----
  const sectionTabs = (
    <div className="segmented-tabs" role="tablist" aria-label="Plan sections">
      <button
        type="button"
        role="tab"
        aria-selected={section === "schedule"}
        className={`segmented-tab ${section === "schedule" ? "active" : ""}`}
        onClick={() => switchSection("schedule")}
      >
        Weekly Plan
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={section === "exercises"}
        className={`segmented-tab ${section === "exercises" ? "active" : ""}`}
        onClick={() => switchSection("exercises")}
      >
        Add Exercises ({allExercises.length})
      </button>
    </div>
  );

  // ---- SECTION: Exercise Library ----
  if (section === "exercises") {
    const pendingDelete = confirmDeleteLibId
      ? data.exercises[confirmDeleteLibId]
      : null;

    return (
      <section className="screen">
        <p className="eyebrow">EXERCISE LIBRARY</p>
        <h1>
          Plan<span className="brand-dot">.</span>
        </h1>
        {sectionTabs}

        {notice.text && (
          <div
            className={`inline-toast ${notice.type === "error" ? "is-error" : ""}`}
            role="status"
          >
            <Icon name={notice.type === "error" ? "close" : "check"} size={15} />
            <span>{notice.text}</span>
          </div>
        )}

        <div className="plan-card">
          <p className="eyebrow">ADD NEW EXERCISE</p>
          <p className="muted card-helper">
            Just save the exercise name here. You&apos;ll choose how many sets to do when adding it to a workout plan.
          </p>
          <form className="inline-create-form no-top-margin" onSubmit={handleAddToLibrary}>
            <input
              className="plan-input"
              value={newLibExerciseName}
              maxLength={80}
              onChange={(e) => setNewLibExerciseName(e.target.value)}
              placeholder="e.g. Incline Dumbbell Press"
              aria-label="New exercise name"
            />
            <button type="submit" className="primary-button">
              <Icon name="plus" size={17} /> Add
            </button>
          </form>
        </div>

        <div className="plan-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">SAVED EXERCISES</p>
              <h2>{allExercises.length} total</h2>
            </div>
          </div>

          <div className="search-box">
            <Icon name="search" size={17} />
            <input
              type="search"
              value={librarySearch}
              onFocus={(e) => scrollInputIntoView(e.currentTarget.closest(".search-box"))}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="Search exercises..."
              aria-label="Search saved exercises"
            />
            {librarySearch && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setLibrarySearch("")}
                aria-label="Clear search"
              >
                <Icon name="close" size={15} />
              </button>
            )}
          </div>

          {filteredLibrary.length === 0 ? (
            <p className="muted editor-empty">
              {allExercises.length === 0
                ? "No exercises yet. Add your first one above."
                : `No exercises match "${librarySearch}".`}
            </p>
          ) : (
            <div className="library-list">
              {filteredLibrary.map((exercise) => {
                const isEditing = editingLibId === exercise.id;
                return (
                  <div className="library-row" key={exercise.id}>
                    {isEditing ? (
                      <div className="rename-card-body full-width">
                        <input
                          className="plan-input"
                          value={editingLibName}
                          maxLength={80}
                          onChange={(e) => setEditingLibName(e.target.value)}
                          autoFocus
                        />
                        <div className="rename-card-actions">
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => setEditingLibId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="primary-button"
                            onClick={() => saveRenameLibraryExercise(exercise.id)}
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <span className="library-name">{exercise.name}</span>
                        <div className="plan-ex-buttons">
                          <button
                            type="button"
                            aria-label={`Rename ${exercise.name}`}
                            onClick={() => {
                              setEditingLibId(exercise.id);
                              setEditingLibName(exercise.name);
                            }}
                          >
                            <Icon name="edit" size={15} />
                          </button>
                          <button
                            type="button"
                            className="remove-exercise-button"
                            aria-label={`Delete ${exercise.name}`}
                            onClick={() => setConfirmDeleteLibId(exercise.id)}
                          >
                            <Icon name="trash" size={15} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {pendingDelete && (
          <div
            className="sheet-backdrop"
            role="presentation"
            onClick={() => setConfirmDeleteLibId(null)}
          >
            <div
              className="bottom-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="del-lib-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sheet-handle" />
              <h2 id="del-lib-title">Delete exercise?</h2>
              <p className="muted">
                &ldquo;{pendingDelete.name}&rdquo; will be removed from your library and any workouts using it. Past workout records in History stay safe.
              </p>
              <div className="sheet-actions">
                <button
                  type="button"
                  className="secondary-button big-tap"
                  onClick={() => setConfirmDeleteLibId(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary-button danger-button big-tap"
                  onClick={() => handleDeleteLibraryExercise(pendingDelete.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // ---- SECTION: Weekly Plan Overview ----
  if (editingDay === null) {
    return (
      <section className="screen">
        <p className="eyebrow">WEEKLY SCHEDULE</p>
        <h1>
          Plan<span className="brand-dot">.</span>
        </h1>
        {sectionTabs}
        <p className="muted">
          Tap any day below to assign a workout, set it to Rest, or choose exercises and sets.
        </p>

        {Object.keys(data.workouts).length === 0 && onLoadStarter && (
          <div className="resume-banner starter-banner">
            <div className="resume-banner-copy">
              <span className="eyebrow">QUICK START</span>
              <strong>Need a starting point?</strong>
              <p className="muted">
                Load an editable Push / Pull / Legs split in one tap, or create your own workouts below.
              </p>
            </div>
            <button
              type="button"
              className="primary-button big-tap"
              onClick={onLoadStarter}
            >
              <Icon name="plus" size={17} />
              Load Push / Pull / Legs
            </button>
          </div>
        )}

        <div className="plan-list">
          {WEEKDAYS.map((day, index) => {
            const workoutId = data.schedule[index];
            const workout = workoutId ? data.workouts[workoutId] : null;
            const isToday = index === todayIndex;
            const exerciseCount = workout
              ? workout.exerciseIds.filter((id) => data.exercises[id]).length
              : 0;

            return (
              <button
                type="button"
                className={`plan-item plan-selectable ${isToday ? "is-today-row" : ""}`}
                key={day}
                onClick={() => openDayEditor(index)}
              >
                <span className={`plan-day ${isToday ? "is-today-badge" : ""}`}>
                  <span className="plan-day-name">{day.slice(0, 3)}</span>
                  <span className="plan-day-number">
                    {workout ? exerciseCount : "—"}
                  </span>
                </span>
                <span className="plan-info">
                  <span className="plan-title-line">
                    <strong>{workout?.name || "Rest Day"}</strong>
                    {isToday && <span className="today-chip">TODAY</span>}
                  </span>
                  <span className="muted">
                    {workout
                      ? `${exerciseCount} ${exerciseCount === 1 ? "exercise" : "exercises"} · Tap to edit`
                      : "Recovery day · Tap to change"}
                  </span>
                </span>
                <span className="plan-edit-pill">
                  <Icon name="edit" size={14} />
                  <span>Edit</span>
                </span>
              </button>
            );
          })}
        </div>

        <p className="footnote">
          Tip: Add exercises in the <strong>Add Exercises</strong> tab, then pick them here and set how many sets you want for each workout.
        </p>
      </section>
    );
  }

  // ---- SECTION: Day Editor Drill-In ----
  const selectedWorkoutId = data.schedule[editingDay] ?? "";
  const selectedWorkout = selectedWorkoutId
    ? data.workouts[selectedWorkoutId]
    : null;
  const allWorkouts = Object.values(data.workouts);
  const usedExerciseIds = selectedWorkout?.exerciseIds ?? [];
  const isToday = editingDay === todayIndex;

  const trimmedSearch = workoutSearch.trim().toLowerCase();
  const pickerExercises = allExercises.filter((ex) =>
    ex.name.toLowerCase().includes(trimmedSearch)
  );
  const exactMatchExists = allExercises.some(
    (ex) => ex.name.trim().toLowerCase() === trimmedSearch
  );

  function assignWorkout(workoutId) {
    updateData((current) => {
      const schedule = [...current.schedule];
      schedule[editingDay] = workoutId || null;
      return { ...current, schedule };
    });
    setEditingExerciseId(null);
    setConfirmDeleteWorkout(false);
    setCreatingWorkout(false);
    showNotice(
      workoutId
        ? `${WEEKDAYS[editingDay]} updated to ${data.workouts[workoutId]?.name || "workout"}.`
        : `${WEEKDAYS[editingDay]} set to Rest Day.`
    );
  }

  function handleCreateWorkout(event) {
    event.preventDefault();
    const trimmed = newWorkoutName.trim();
    if (!trimmed) {
      showNotice("Enter a workout name first.", "error");
      return;
    }

    const id = createId("workout");
    updateData((current) => ({
      ...current,
      workouts: {
        ...current.workouts,
        [id]: { id, name: trimmed, exerciseIds: [], exerciseSets: {} },
      },
      schedule: current.schedule.map((workoutId, index) =>
        index === editingDay ? id : workoutId
      ),
    }));

    setNewWorkoutName("");
    setCreatingWorkout(false);
    showNotice(`Created "${trimmed}". Pick exercises from the list below.`);
  }

  function renameWorkout(name) {
    if (!selectedWorkoutId) return;
    updateData((current) => ({
      ...current,
      workouts: {
        ...current.workouts,
        [selectedWorkoutId]: {
          ...current.workouts[selectedWorkoutId],
          name,
        },
      },
    }));
  }

  function handleDeleteWorkout() {
    if (!selectedWorkoutId) return;
    const removedName = selectedWorkout?.name || "Workout";

    updateData((current) => {
      const workouts = { ...current.workouts };
      delete workouts[selectedWorkoutId];

      const schedule = current.schedule.map((id) =>
        id === selectedWorkoutId ? null : id
      );

      return { ...current, workouts, schedule };
    });

    setConfirmDeleteWorkout(false);
    showNotice(`Deleted "${removedName}". Assigned days are now Rest Day.`);
  }

  function addExerciseToWorkout(exerciseId) {
    if (!selectedWorkoutId) return;
    const ex = data.exercises[exerciseId];
    if (!ex) return;

    updateData((current) => {
      const workout = current.workouts[selectedWorkoutId];
      if (!workout || workout.exerciseIds.includes(exerciseId)) return current;

      return {
        ...current,
        workouts: {
          ...current.workouts,
          [selectedWorkoutId]: {
            ...workout,
            exerciseIds: [...workout.exerciseIds, exerciseId],
            exerciseSets: {
              ...(workout.exerciseSets ?? {}),
              [exerciseId]: pickerSets,
            },
          },
        },
      };
    });

    showNotice(`Added "${ex.name}" (${pickerSets} ${pickerSets === 1 ? "set" : "sets"}).`);
  }

  function createAndAddExercise() {
    const name = workoutSearch.trim();
    if (!selectedWorkoutId || !name) return;

    const reusedId = findMatchingHistoryId(data.lastPerformance, name);
    const id = reusedId || createId("ex");
    updateData((current) => {
      const workout = current.workouts[selectedWorkoutId];
      if (!workout) return current;

      return {
        ...current,
        exercises: {
          ...current.exercises,
          [id]: {
            id,
            name,
            unit: current.lastPerformance?.[id]?.unit ?? "kg",
          },
        },
        workouts: {
          ...current.workouts,
          [selectedWorkoutId]: {
            ...workout,
            exerciseIds: [...workout.exerciseIds, id],
            exerciseSets: {
              ...(workout.exerciseSets ?? {}),
              [id]: pickerSets,
            },
          },
        },
      };
    });

    setWorkoutSearch("");
    showNotice(
      reusedId
        ? `Restored & added "${name}" (${pickerSets} ${pickerSets === 1 ? "set" : "sets"}) with previous records.`
        : `Created & added "${name}" (${pickerSets} ${pickerSets === 1 ? "set" : "sets"}).`
    );
  }

  function startRenameExercise(exercise) {
    setEditingExerciseId(exercise.id);
    setEditingExerciseName(exercise.name);
  }

  function saveRenameExercise(exerciseId) {
    const trimmed = editingExerciseName.trim();
    if (!trimmed) {
      showNotice("Exercise name cannot be empty.", "error");
      return;
    }

    updateData((current) => ({
      ...current,
      exercises: {
        ...current.exercises,
        [exerciseId]: {
          ...current.exercises[exerciseId],
          name: trimmed,
        },
      },
    }));
    setEditingExerciseId(null);
    setEditingExerciseName("");
    showNotice(`Renamed to "${trimmed}". History is kept.`);
  }

  function removeExercise(exerciseId) {
    if (!selectedWorkoutId) return;
    const removed = data.exercises[exerciseId];

    updateData((current) => {
      const workout = current.workouts[selectedWorkoutId];
      const nextSets = { ...(workout.exerciseSets ?? {}) };
      delete nextSets[exerciseId];

      return {
        ...current,
        workouts: {
          ...current.workouts,
          [selectedWorkoutId]: {
            ...workout,
            exerciseIds: workout.exerciseIds.filter((id) => id !== exerciseId),
            exerciseSets: nextSets,
          },
        },
      };
    });

    showNotice(`Removed "${removed?.name || "Exercise"}" from this workout.`);
  }

  function changeWorkoutExerciseSets(exerciseId, amount) {
    if (!selectedWorkoutId) return;
    updateData((current) => {
      const workout = current.workouts[selectedWorkoutId];
      const exercise = current.exercises[exerciseId];
      if (!workout || !exercise) return current;

      const currentSets = getWorkoutExerciseSets(workout, exercise);
      const nextSets = Math.min(20, Math.max(1, currentSets + amount));

      return {
        ...current,
        workouts: {
          ...current.workouts,
          [selectedWorkoutId]: {
            ...workout,
            exerciseSets: {
              ...(workout.exerciseSets ?? {}),
              [exerciseId]: nextSets,
            },
          },
        },
      };
    });
  }

  function moveExercise(index, direction) {
    if (!selectedWorkout) return;

    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= selectedWorkout.exerciseIds.length) return;

    const exerciseIds = [...selectedWorkout.exerciseIds];
    [exerciseIds[index], exerciseIds[targetIndex]] = [
      exerciseIds[targetIndex],
      exerciseIds[index],
    ];

    updateData((current) => ({
      ...current,
      workouts: {
        ...current.workouts,
        [selectedWorkoutId]: {
          ...current.workouts[selectedWorkoutId],
          exerciseIds,
        },
      },
    }));
  }

  return (
    <section className="screen">
      <button type="button" className="back-button" onClick={closeDayEditor}>
        <Icon name="back" size={19} /> All days
      </button>

      <div className="editor-header-row">
        <div>
          <p className="eyebrow">
            {isToday ? "EDITING TODAY" : "EDITING DAY"}
          </p>
          <h1>
            {WEEKDAYS[editingDay]}
            <span className="brand-dot">.</span>
          </h1>
        </div>
        {isToday && <span className="today-chip">TODAY</span>}
      </div>

      <div className="day-pills-row" role="tablist" aria-label="Switch day">
        {WEEKDAYS.map((day, idx) => (
          <button
            key={day}
            type="button"
            role="tab"
            aria-selected={idx === editingDay}
            className={`day-pill ${idx === editingDay ? "active" : ""}`}
            onClick={() => openDayEditor(idx)}
          >
            {day.slice(0, 3)}
          </button>
        ))}
      </div>

      {notice.text && (
        <div
          className={`inline-toast ${notice.type === "error" ? "is-error" : ""}`}
          role="status"
        >
          <Icon name={notice.type === "error" ? "close" : "check"} size={15} />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Assign workout card */}
      <div className="plan-card">
        <p className="eyebrow">ASSIGNED WORKOUT</p>

        <div className="workout-chip-grid">
          <button
            type="button"
            className={`workout-chip ${selectedWorkoutId === "" ? "selected" : ""}`}
            onClick={() => assignWorkout("")}
          >
            Rest Day
          </button>
          {allWorkouts.map((workout) => (
            <button
              key={workout.id}
              type="button"
              className={`workout-chip ${selectedWorkoutId === workout.id ? "selected" : ""}`}
              onClick={() => assignWorkout(workout.id)}
            >
              {workout.name || "Untitled"}
            </button>
          ))}
          <button
            type="button"
            className="workout-chip add-chip"
            onClick={() => {
              setCreatingWorkout(!creatingWorkout);
              setNewWorkoutName("");
            }}
          >
            <Icon name="plus" size={14} />
            New workout
          </button>
        </div>

        {creatingWorkout && (
          <form className="inline-create-form" onSubmit={handleCreateWorkout}>
            <input
              className="plan-input"
              value={newWorkoutName}
              maxLength={60}
              onChange={(e) => setNewWorkoutName(e.target.value)}
              placeholder="Workout name (e.g. Arms & Core)"
              aria-label="New workout name"
              autoFocus
            />
            <button type="submit" className="primary-button">
              Create
            </button>
          </form>
        )}
      </div>

      {selectedWorkout && (
        <>
          <div className="plan-card">
            <label className="field-label no-top-margin" htmlFor="workout-name-edit">
              Workout name
            </label>
            <input
              id="workout-name-edit"
              className="plan-input"
              value={selectedWorkout.name}
              maxLength={60}
              onChange={(e) => renameWorkout(e.target.value)}
              placeholder="e.g. Push Day"
            />
          </div>

          <div className="plan-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">IN THIS WORKOUT</p>
                <h2>{selectedWorkout.exerciseIds.length} exercises</h2>
              </div>
            </div>

            {selectedWorkout.exerciseIds.length === 0 ? (
              <p className="muted editor-empty">
                No exercises yet. Search and add from the list below.
              </p>
            ) : (
              <div className="plan-exercise-list">
                {selectedWorkout.exerciseIds.map((exerciseId, index) => {
                  const exercise = data.exercises[exerciseId];
                  if (!exercise) return null;
                  const setsCount = getWorkoutExerciseSets(selectedWorkout, exercise);
                  const isRenaming = editingExerciseId === exerciseId;

                  return (
                    <div className="plan-ex-card" key={exerciseId}>
                      {isRenaming ? (
                        <div className="rename-card-body">
                          <label className="field-label no-top-margin">
                            Rename exercise
                          </label>
                          <input
                            className="plan-input"
                            value={editingExerciseName}
                            maxLength={80}
                            onChange={(e) => setEditingExerciseName(e.target.value)}
                            autoFocus
                          />
                          <div className="rename-card-actions">
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => setEditingExerciseId(null)}
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="primary-button"
                              onClick={() => saveRenameExercise(exerciseId)}
                            >
                              Save name
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="plan-ex-top">
                            <span className="exercise-number">
                              {String(index + 1).padStart(2, "0")}
                            </span>
                            <div className="plan-ex-title">
                              <strong>{exercise.name}</strong>
                              <span className="muted">
                                {setsCount} {setsCount === 1 ? "set" : "sets"} in this workout
                              </span>
                            </div>
                          </div>

                          <div className="plan-ex-controls">
                            <div className="plan-sets-control">
                              <span className="plan-sets-label">Sets</span>
                              <div className="set-stepper">
                                <button
                                  type="button"
                                  aria-label={`Decrease sets for ${exercise.name}`}
                                  disabled={setsCount <= 1}
                                  onClick={() => changeWorkoutExerciseSets(exerciseId, -1)}
                                >
                                  −
                                </button>
                                <strong>{setsCount}</strong>
                                <button
                                  type="button"
                                  aria-label={`Increase sets for ${exercise.name}`}
                                  disabled={setsCount >= 20}
                                  onClick={() => changeWorkoutExerciseSets(exerciseId, 1)}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            <div className="plan-ex-buttons">
                              <button
                                type="button"
                                aria-label={`Rename ${exercise.name}`}
                                onClick={() => startRenameExercise(exercise)}
                              >
                                <Icon name="edit" size={16} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${exercise.name} up`}
                                disabled={index === 0}
                                onClick={() => moveExercise(index, -1)}
                              >
                                <Icon name="up" size={17} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Move ${exercise.name} down`}
                                disabled={
                                  index === selectedWorkout.exerciseIds.length - 1
                                }
                                onClick={() => moveExercise(index, 1)}
                              >
                                <Icon name="down" size={17} />
                              </button>
                              <button
                                type="button"
                                className="remove-exercise-button"
                                aria-label={`Remove ${exercise.name}`}
                                onClick={() => setConfirmRemoveExId(exerciseId)}
                              >
                                <Icon name="trash" size={16} />
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Searchable Exercise Picker */}
          <div className="plan-card">
            <div className="picker-header-block">
              <p className="eyebrow">ADD FROM EXERCISES</p>
              <p className="muted card-helper no-bottom">
                Choose default sets, then tap any exercise to add it.
              </p>
            </div>

            <div className="picker-sets-bar">
              <span className="picker-sets-label">Default sets</span>
              <div className="set-stepper">
                <button
                  type="button"
                  onClick={() => setPickerSets((s) => Math.max(1, s - 1))}
                  disabled={pickerSets <= 1}
                  aria-label="Decrease default sets"
                >
                  −
                </button>
                <strong>{pickerSets}</strong>
                <button
                  type="button"
                  onClick={() => setPickerSets((s) => Math.min(20, s + 1))}
                  disabled={pickerSets >= 20}
                  aria-label="Increase default sets"
                >
                  +
                </button>
              </div>
            </div>

            <div className="search-box">
              <Icon name="search" size={17} />
              <input
                type="search"
                value={workoutSearch}
                onFocus={(e) => scrollInputIntoView(e.currentTarget.closest(".search-box"))}
                onChange={(e) => setWorkoutSearch(e.target.value)}
                placeholder="Search exercises..."
                aria-label="Search exercises to add"
              />
              {workoutSearch && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setWorkoutSearch("")}
                  aria-label="Clear search"
                >
                  <Icon name="close" size={15} />
                </button>
              )}
            </div>

            <div className="picker-exercise-list">
              {pickerExercises.map((exercise) => {
                const alreadyAdded = usedExerciseIds.includes(exercise.id);
                return (
                  <button
                    key={exercise.id}
                    type="button"
                    disabled={alreadyAdded}
                    className={`picker-ex-row ${alreadyAdded ? "is-added" : ""}`}
                    onClick={() => addExerciseToWorkout(exercise.id)}
                  >
                    <span>{exercise.name}</span>
                    {alreadyAdded ? (
                      <span className="added-tag">
                        <Icon name="check" size={13} /> Added
                      </span>
                    ) : (
                      <span className="add-tag">
                        <Icon name="plus" size={14} /> Add ({pickerSets})
                      </span>
                    )}
                  </button>
                );
              })}

              {pickerExercises.length === 0 && !trimmedSearch && (
                <p className="muted editor-empty">
                  No exercises in your library yet. Type a name above to create one.
                </p>
              )}

              {trimmedSearch && !exactMatchExists && (
                <button
                  type="button"
                  className="picker-ex-row create-row"
                  onClick={createAndAddExercise}
                >
                  <span>
                    Create &ldquo;{workoutSearch.trim()}&rdquo; &amp; add ({pickerSets}{" "}
                    {pickerSets === 1 ? "set" : "sets"})
                  </span>
                  <Icon name="plus" size={16} />
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            className="secondary-button full-button danger-text"
            onClick={() => setConfirmDeleteWorkout(true)}
          >
            <Icon name="trash" size={16} /> Delete &ldquo;
            {selectedWorkout.name || "workout"}&rdquo;
          </button>
        </>
      )}

      {confirmRemoveExId && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setConfirmRemoveExId(null)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rem-ex-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <h2 id="rem-ex-title">Remove exercise from workout?</h2>
            <p className="muted">
              Are you sure you want to remove{" "}
              <strong>{data.exercises[confirmRemoveExId]?.name || "this exercise"}</strong>{" "}
              from {selectedWorkout?.name || "this workout"}? Past records stay saved.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="secondary-button big-tap"
                onClick={() => setConfirmRemoveExId(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button danger-button big-tap"
                onClick={() => {
                  const id = confirmRemoveExId;
                  setConfirmRemoveExId(null);
                  removeExercise(id);
                }}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteWorkout && (
        <div
          className="sheet-backdrop"
          role="presentation"
          onClick={() => setConfirmDeleteWorkout(false)}
        >
          <div
            className="bottom-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="del-workout-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle" />
            <h2 id="del-workout-title">Delete this workout?</h2>
            <p className="muted">
              &ldquo;{selectedWorkout?.name || "This workout"}&rdquo; will be removed.
              Any days using it will become Rest Day. Your exercise history stays safe.
            </p>
            <div className="sheet-actions">
              <button
                type="button"
                className="secondary-button big-tap"
                onClick={() => setConfirmDeleteWorkout(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="primary-button danger-button big-tap"
                onClick={handleDeleteWorkout}
              >
                Delete workout
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
