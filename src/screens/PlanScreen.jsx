import { useState } from "react";
import { ExerciseSearchModal } from "../components/ExerciseSearchModal.jsx";
import { Icon } from "../components/Icons.jsx";
import { ModalSheet } from "../components/ModalSheet.jsx";
import { useToast } from "../components/ToastContext.jsx";
import {
  createDefaultCategories,
  inferCategoriesForExercise,
} from "../data/categories.js";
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

export function PlanScreen({ data, updateData, onLoadStarter }) {
  const todayIndex = getWeekdayIndex();
  const [section, setSection] = useState("schedule"); // "schedule" | "exercises"
  const [editingDay, setEditingDay] = useState(null); // null = weekly overview, 0..6 = day editor

  // Library & Category state
  const [librarySearch, setLibrarySearch] = useState("");
  const [newLibExerciseName, setNewLibExerciseName] = useState("");
  const [newLibCategoryIds, setNewLibCategoryIds] = useState([]);
  const [expandedCategoryId, setExpandedCategoryId] = useState("cat-chest");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [renamingCategoryId, setRenamingCategoryId] = useState(null);
  const [renamingCategoryName, setRenamingCategoryName] = useState("");
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState(null);
  const [editingLibId, setEditingLibId] = useState(null);
  const [editingLibName, setEditingLibName] = useState("");
  const [editingLibCategoryIds, setEditingLibCategoryIds] = useState([]);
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
  const [searchModalMode, setSearchModalMode] = useState(null); // null | "library" | "picker"

  const { showToast } = useToast();

  // Back button hierarchy inside Plan: rename -> day editor -> exercises tab
  useBackHandler(section === "exercises", () => {
    setSection("schedule");
    setEditingLibId(null);
    setConfirmDeleteLibId(null);
    return true;
  });
  useBackHandler(editingDay !== null, () => {
    setEditingDay(null);
    setEditingExerciseId(null);
    setCreatingWorkout(false);
    setConfirmDeleteWorkout(false);
    setWorkoutSearch("");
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
  useBackHandler(creatingCategory, () => {
    setCreatingCategory(false);
    return true;
  });

  function showNotice(text, type = "success") {
    showToast(text, type);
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeDayEditor() {
    setEditingDay(null);
    setEditingExerciseId(null);
    setCreatingWorkout(false);
    setConfirmDeleteWorkout(false);
    setWorkoutSearch("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchSection(nextSection) {
    setSection(nextSection);
    setEditingDay(null);
    setEditingLibId(null);
    setConfirmDeleteLibId(null);
  }

  // ---- Categories & Exercise Library handlers ----
  const categories =
    Array.isArray(data.categories) && data.categories.length > 0
      ? data.categories
      : createDefaultCategories();
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const allExercises = Object.values(data.exercises).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  function toggleCategoryId(list, id) {
    return list.includes(id)
      ? list.filter((item) => item !== id)
      : [...list, id];
  }

  function handleCreateCategory(event) {
    event.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      showNotice("Enter a category name first.", "error");
      return;
    }

    const exists = categories.find(
      (cat) => cat.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      showNotice(`"${exists.name}" category already exists.`, "error");
      return;
    }

    const id = createId("cat");
    updateData((current) => ({
      ...current,
      categories: [
        ...(Array.isArray(current.categories) && current.categories.length > 0
          ? current.categories
          : createDefaultCategories()),
        { id, name: trimmed, isCustom: true },
      ],
    }));
    setNewCategoryName("");
    setCreatingCategory(false);
    setExpandedCategoryId(id);
    showNotice(`Created category "${trimmed}".`);
  }

  function handleSaveRenameCategory(categoryId) {
    const trimmed = renamingCategoryName.trim();
    if (!trimmed) {
      showNotice("Category name cannot be empty.", "error");
      return;
    }

    const exists = categories.find(
      (cat) =>
        cat.id !== categoryId &&
        cat.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      showNotice(`"${exists.name}" category already exists.`, "error");
      return;
    }

    updateData((current) => ({
      ...current,
      categories: (current.categories ?? createDefaultCategories()).map((cat) =>
        cat.id === categoryId ? { ...cat, name: trimmed } : cat
      ),
    }));
    setRenamingCategoryId(null);
    setRenamingCategoryName("");
    showNotice(`Renamed category to "${trimmed}".`);
  }

  function handleDeleteCategory(categoryId) {
    // Guard against deleting the very last category so at least 1 remains
    if (categories.length <= 1) {
      showNotice("Keep at least one category.", "error");
      setConfirmDeleteCategoryId(null);
      return;
    }

    const target = categories.find((c) => c.id === categoryId);
    updateData((current) => {
      const nextCategories = (
        current.categories ?? createDefaultCategories()
      ).filter((cat) => cat.id !== categoryId);

      // Keep all exercises safe — only remove the deleted category ID
      const nextExercises = Object.fromEntries(
        Object.entries(current.exercises ?? {}).map(([exId, ex]) => [
          exId,
          {
            ...ex,
            categoryIds: (ex.categoryIds ?? []).filter(
              (cid) => cid !== categoryId
            ),
          },
        ])
      );

      return {
        ...current,
        categories: nextCategories,
        exercises: nextExercises,
      };
    });

    if (expandedCategoryId === categoryId) {
      setExpandedCategoryId(null);
    }
    setNewLibCategoryIds((prev) => prev.filter((id) => id !== categoryId));
    setEditingLibCategoryIds((prev) => prev.filter((id) => id !== categoryId));
    setConfirmDeleteCategoryId(null);
    showNotice(
      `Removed category "${target?.name || "Category"}". Its exercises were kept.`
    );
  }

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

    const assignedCategories =
      newLibCategoryIds.length > 0
        ? newLibCategoryIds
        : inferCategoriesForExercise(name).filter((cid) =>
            categoryMap.has(cid)
          );

    const reusedId = findMatchingHistoryId(data.lastPerformance, name);
    const id = reusedId || createId("ex");
    updateData((current) => ({
      ...current,
      exercises: {
        ...current.exercises,
        [id]: {
          id,
          name,
          categoryIds: assignedCategories,
          unit: current.lastPerformance?.[id]?.unit ?? "kg",
        },
      },
    }));
    setNewLibExerciseName("");
    if (assignedCategories.length > 0) {
      setExpandedCategoryId(assignedCategories[0]);
    }
    showNotice(
      reusedId
        ? `Restored "${name}" with its previous workout records.`
        : `Added "${name}" to your exercises.`
    );
  }

  function openEditLibraryExercise(exercise) {
    setEditingLibId(exercise.id);
    setEditingLibName(exercise.name);
    setEditingLibCategoryIds(
      Array.isArray(exercise.categoryIds) ? exercise.categoryIds : []
    );
  }

  function saveEditLibraryExercise(exerciseId) {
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
          categoryIds: editingLibCategoryIds,
        },
      },
    }));
    setEditingLibId(null);
    setEditingLibName("");
    setEditingLibCategoryIds([]);
    showNotice(`Updated "${trimmed}". History stays linked.`);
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

  // ---- SECTION: Exercise Library (Category-First) ----
  if (section === "exercises") {
    const pendingDelete = confirmDeleteLibId
      ? data.exercises[confirmDeleteLibId]
      : null;
    const pendingDeleteCat = confirmDeleteCategoryId
      ? categories.find((c) => c.id === confirmDeleteCategoryId)
      : null;

    const uncategorizedExercises = allExercises.filter(
      (ex) =>
        !Array.isArray(ex.categoryIds) ||
        ex.categoryIds.filter((cid) => categoryMap.has(cid)).length === 0
    );

    const activeSearchModalCategory =
      expandedCategoryId && expandedCategoryId !== "uncategorized"
        ? expandedCategoryId
        : "all";

    return (
      <section className="screen">
        <p className="eyebrow">EXERCISE LIBRARY</p>
        <h1>
          Plan<span className="brand-dot">.</span>
        </h1>
        {sectionTabs}

        <div className="plan-card">
          <p className="eyebrow">ADD NEW EXERCISE</p>
          <p className="muted card-helper">
            Add the exercise name and optionally tag one or more body parts. Sets are chosen inside your workout plan.
          </p>
          <form className="inline-create-form no-top-margin" onSubmit={handleAddToLibrary}>
            <input
              className="plan-input"
              value={newLibExerciseName}
              maxLength={80}
              onChange={(e) => setNewLibExerciseName(e.target.value)}
              placeholder="e.g. Cable Fly"
              aria-label="New exercise name"
            />
            <button type="submit" className="primary-button">
              <Icon name="plus" size={17} /> Add
            </button>
          </form>

          <div className="cat-assign-row" aria-label="Assign categories">
            {categories.map((cat) => {
              const active = newLibCategoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-assign-chip ${active ? "active" : ""}`}
                  aria-pressed={active}
                  onClick={() =>
                    setNewLibCategoryIds((prev) => toggleCategoryId(prev, cat.id))
                  }
                >
                  {active && <Icon name="check" size={12} />}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="plan-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">BROWSE BY CATEGORY</p>
              <h2>
                {allExercises.length} {allExercises.length === 1 ? "exercise" : "exercises"}
                <span className="heading-meta"> · {categories.length} groups</span>
              </h2>
            </div>
            <button
              type="button"
              className="inline-action-button edit-plan-link"
              onClick={() => {
                setCreatingCategory((v) => !v);
                setNewCategoryName("");
              }}
            >
              <Icon name={creatingCategory ? "close" : "plus"} size={14} />
              {creatingCategory ? "Cancel" : "Category"}
            </button>
          </div>

          {creatingCategory && (
            <form className="cat-create-box" onSubmit={handleCreateCategory}>
              <input
                className="plan-input"
                value={newCategoryName}
                maxLength={40}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name (e.g. Calves)"
                aria-label="New category name"
                autoFocus
              />
              <button type="submit" className="primary-button">
                Create
              </button>
            </form>
          )}

          <button
            type="button"
            className="search-box search-trigger-btn lg-inline-trigger"
            onClick={() => setSearchModalMode("library")}
            aria-haspopup="dialog"
          >
            <Icon name="search" size={17} />
            <span className={librarySearch ? "trigger-text" : "trigger-placeholder"}>
              {librarySearch || "Search across all categories..."}
            </span>
          </button>

          <div className="cat-accordion">
            {categories.map((cat) => {
              const items = allExercises.filter((ex) =>
                (ex.categoryIds ?? []).includes(cat.id)
              );
              const isExpanded = expandedCategoryId === cat.id;
              const isRenamingCat = renamingCategoryId === cat.id;

              return (
                <div
                  className={`cat-card ${isExpanded ? "is-expanded" : ""}`}
                  key={cat.id}
                >
                  <button
                    type="button"
                    className="cat-card-header"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedCategoryId(isExpanded ? null : cat.id)
                    }
                  >
                    <span className="cat-card-title-wrap">
                      <strong>{cat.name}</strong>
                      {cat.isCustom && (
                        <span className="cat-custom-tag">Custom</span>
                      )}
                    </span>
                    <span className="cat-card-meta">
                      <span className="cat-count-pill">{items.length}</span>
                      <span
                        className={`cat-chevron ${isExpanded ? "is-open" : ""}`}
                      >
                        <Icon name="chevronRight" size={17} />
                      </span>
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="cat-card-body">
                      <div className="cat-manage-bar">
                        {isRenamingCat ? (
                          <div className="cat-rename-row">
                            <input
                              className="plan-input"
                              value={renamingCategoryName}
                              maxLength={40}
                              onChange={(e) =>
                                setRenamingCategoryName(e.target.value)
                              }
                              autoFocus
                            />
                            <button
                              type="button"
                              className="primary-button"
                              onClick={() => handleSaveRenameCategory(cat.id)}
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="cat-manage-btn"
                              onClick={() => {
                                setRenamingCategoryId(cat.id);
                                setRenamingCategoryName(cat.name);
                              }}
                            >
                              <Icon name="edit" size={13} /> Rename
                            </button>
                            <button
                              type="button"
                              className="cat-manage-btn is-danger"
                              onClick={() => setConfirmDeleteCategoryId(cat.id)}
                            >
                              <Icon name="trash" size={13} /> Delete category
                            </button>
                          </>
                        )}
                      </div>

                      {items.length === 0 ? (
                        <div className="cat-empty">
                          <p className="muted">No exercises in {cat.name} yet.</p>
                          <button
                            type="button"
                            className="secondary-button cat-empty-btn"
                            onClick={() => {
                              setNewLibCategoryIds([cat.id]);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                          >
                            <Icon name="plus" size={14} /> Add to {cat.name}
                          </button>
                        </div>
                      ) : (
                        <div className="library-list">
                          {items.map((exercise) => {
                            const isEditing = editingLibId === exercise.id;
                            const otherCats = (exercise.categoryIds ?? [])
                              .filter((cid) => cid !== cat.id && categoryMap.has(cid))
                              .map((cid) => categoryMap.get(cid));

                            return (
                              <div className="library-row" key={`${cat.id}-${exercise.id}`}>
                                {isEditing ? (
                                  <div className="rename-card-body full-width">
                                    <input
                                      className="plan-input"
                                      value={editingLibName}
                                      maxLength={80}
                                      onChange={(e) => setEditingLibName(e.target.value)}
                                      autoFocus
                                    />
                                    <div className="cat-assign-row compact">
                                      {categories.map((c) => {
                                        const active = editingLibCategoryIds.includes(c.id);
                                        return (
                                          <button
                                            key={c.id}
                                            type="button"
                                            className={`cat-assign-chip ${active ? "active" : ""}`}
                                            aria-pressed={active}
                                            onClick={() =>
                                              setEditingLibCategoryIds((prev) =>
                                                toggleCategoryId(prev, c.id)
                                              )
                                            }
                                          >
                                            {active && <Icon name="check" size={11} />}
                                            <span>{c.name}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                    <div className="rename-card-actions">
                                      <button
                                        type="button"
                                        className="secondary-button"
                                        onClick={() => {
                                          setEditingLibId(null);
                                          setEditingLibCategoryIds([]);
                                        }}
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        className="primary-button"
                                        onClick={() => saveEditLibraryExercise(exercise.id)}
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <>
                                    <div className="library-item-info">
                                      <span className="library-name">{exercise.name}</span>
                                      {otherCats.length > 0 && (
                                        <span className="library-subcats">
                                          Also: {otherCats.join(", ")}
                                        </span>
                                      )}
                                    </div>
                                    <div className="plan-ex-buttons">
                                      <button
                                        type="button"
                                        aria-label={`Edit ${exercise.name}`}
                                        onClick={() => openEditLibraryExercise(exercise)}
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
                  )}
                </div>
              );
            })}

            {uncategorizedExercises.length > 0 && (
              <div
                className={`cat-card ${
                  expandedCategoryId === "uncategorized" ? "is-expanded" : ""
                }`}
              >
                <button
                  type="button"
                  className="cat-card-header"
                  aria-expanded={expandedCategoryId === "uncategorized"}
                  onClick={() =>
                    setExpandedCategoryId(
                      expandedCategoryId === "uncategorized"
                        ? null
                        : "uncategorized"
                    )
                  }
                >
                  <span className="cat-card-title-wrap">
                    <strong>Uncategorized</strong>
                  </span>
                  <span className="cat-card-meta">
                    <span className="cat-count-pill">
                      {uncategorizedExercises.length}
                    </span>
                    <span
                      className={`cat-chevron ${
                        expandedCategoryId === "uncategorized" ? "is-open" : ""
                      }`}
                    >
                      <Icon name="chevronRight" size={17} />
                    </span>
                  </span>
                </button>
                {expandedCategoryId === "uncategorized" && (
                  <div className="cat-card-body">
                    <div className="library-list">
                      {uncategorizedExercises.map((exercise) => (
                        <div className="library-row" key={exercise.id}>
                          <span className="library-name">{exercise.name}</span>
                          <div className="plan-ex-buttons">
                            <button
                              type="button"
                              aria-label={`Edit ${exercise.name}`}
                              onClick={() => openEditLibraryExercise(exercise)}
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
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <ModalSheet
          open={Boolean(pendingDeleteCat)}
          onClose={() => setConfirmDeleteCategoryId(null)}
          labelledBy="del-cat-title"
        >
          <h2 id="del-cat-title">Remove category?</h2>
          <p className="muted">
            &ldquo;{pendingDeleteCat?.name}&rdquo; will be removed. All exercises inside it will be kept safely (no exercises or history will be deleted).
          </p>
          <div className="sheet-actions">
            <button
              type="button"
              className="secondary-button big-tap"
              onClick={() => setConfirmDeleteCategoryId(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="primary-button danger-button big-tap"
              onClick={() => handleDeleteCategory(pendingDeleteCat.id)}
            >
              Remove category
            </button>
          </div>
        </ModalSheet>

        <ModalSheet
          open={Boolean(pendingDelete)}
          onClose={() => setConfirmDeleteLibId(null)}
          labelledBy="del-lib-title"
        >
          <h2 id="del-lib-title">Delete exercise?</h2>
          <p className="muted">
            &ldquo;{pendingDelete?.name}&rdquo; will be removed from your library and any workouts using it. Past workout records in History stay safe.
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
        </ModalSheet>

        <ExerciseSearchModal
          open={searchModalMode === "library"}
          mode="library"
          title="Search exercises"
          placeholder="Search exercise or body part..."
          initialQuery={librarySearch}
          exercises={allExercises}
          categories={categories}
          initialCategoryId={activeSearchModalCategory}
          onQueryChange={setLibrarySearch}
          onClose={() => setSearchModalMode(null)}
          onSelectExercise={(exercise) => {
            const firstCat = (exercise.categoryIds ?? []).find((cid) =>
              categoryMap.has(cid)
            );
            setExpandedCategoryId(firstCat || "uncategorized");
            openEditLibraryExercise(exercise);
          }}
          onCreateExercise={(name) => {
            const exists = allExercises.find(
              (ex) => ex.name.trim().toLowerCase() === name.toLowerCase()
            );
            if (exists) {
              showNotice(`"${exists.name}" is already in your exercise list.`, "error");
              return;
            }
            const inferred = inferCategoriesForExercise(name).filter((cid) =>
              categoryMap.has(cid)
            );
            const assigned =
              activeSearchModalCategory !== "all"
                ? [activeSearchModalCategory]
                : inferred;
            const reusedId = findMatchingHistoryId(data.lastPerformance, name);
            const id = reusedId || createId("ex");
            updateData((current) => ({
              ...current,
              exercises: {
                ...current.exercises,
                [id]: {
                  id,
                  name,
                  categoryIds: assigned,
                  unit: current.lastPerformance?.[id]?.unit ?? "kg",
                },
              },
            }));
            setLibrarySearch("");
            if (assigned.length > 0) setExpandedCategoryId(assigned[0]);
            showNotice(
              reusedId
                ? `Restored "${name}" with its previous workout records.`
                : `Added "${name}" to your exercises.`
            );
          }}
        />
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

  function createAndAddExercise(overrideName) {
    const name = String(overrideName ?? workoutSearch).trim();
    if (!selectedWorkoutId || !name) return;

    const inferred = inferCategoriesForExercise(name).filter((cid) =>
      categoryMap.has(cid)
    );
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
            categoryIds: inferred,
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
                            <div className="set-stepper" aria-label="Planned sets">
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

            <button
              type="button"
              className="search-box search-trigger-btn lg-inline-trigger"
              onClick={() => setSearchModalMode("picker")}
              aria-haspopup="dialog"
            >
              <Icon name="search" size={17} />
              <span className={workoutSearch ? "trigger-text" : "trigger-placeholder"}>
                {workoutSearch || "Search or add exercise..."}
              </span>
            </button>

            {trimmedSearch.length > 0 && (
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

                {!exactMatchExists && (
                  <button
                    type="button"
                    className="picker-ex-row create-row"
                    onClick={() => createAndAddExercise()}
                  >
                    <span>
                      Create &ldquo;{workoutSearch.trim()}&rdquo; &amp; add ({pickerSets}{" "}
                      {pickerSets === 1 ? "set" : "sets"})
                    </span>
                    <Icon name="plus" size={16} />
                  </button>
                )}
              </div>
            )}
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

      <ModalSheet
        open={Boolean(confirmRemoveExId)}
        onClose={() => setConfirmRemoveExId(null)}
        labelledBy="rem-ex-title"
      >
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
      </ModalSheet>

      <ModalSheet
        open={confirmDeleteWorkout}
        onClose={() => setConfirmDeleteWorkout(false)}
        labelledBy="del-workout-title"
      >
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
      </ModalSheet>

      <ExerciseSearchModal
        open={searchModalMode === "picker" && Boolean(selectedWorkout)}
        mode="picker"
        title="Select exercise"
        placeholder="Search exercise or body part..."
        initialQuery={workoutSearch}
        exercises={allExercises}
        categories={categories}
        usedExerciseIds={usedExerciseIds}
        pickerSets={pickerSets}
        onChangePickerSets={setPickerSets}
        onQueryChange={setWorkoutSearch}
        onClose={() => setSearchModalMode(null)}
        onSelectExercise={(exercise) => {
          addExerciseToWorkout(exercise.id);
          setWorkoutSearch("");
        }}
        onCreateExercise={(name) => {
          createAndAddExercise(name);
        }}
      />
    </section>
  );
}
