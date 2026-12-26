import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icons.jsx";
import { useBackHandler } from "../utils/backHandler.js";

/**
 * Animated Liquid Glass Exercise Search Popup.
 * Glass material, specular edge highlights, and scroll-edge fade masks
 * adapted from the Liquid Glass Expandable Sidebar reference.
 *
 * Uses a flex-column overlay sized to the live visible viewport so the
 * search input stays pinned at the top above the mobile keyboard while
 * only the results list scrolls underneath.
 */
export function ExerciseSearchModal({ open, ...props }) {
  if (!open) return null;
  return <ExerciseSearchModalContent {...props} />;
}

function ExerciseSearchModalContent({
  mode = "picker", // "picker" | "library"
  title = "Search exercises",
  placeholder = "Type an exercise name...",
  initialQuery = "",
  exercises = [],
  categories = [],
  initialCategoryId = "all",
  usedExerciseIds = [],
  pickerSets = 3,
  onChangePickerSets,
  onClose,
  onSelectExercise,
  onCreateExercise,
  onQueryChange,
}) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialCategoryId);
  const [closing, setClosing] = useState(false);
  const [viewportStyle, setViewportStyle] = useState(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const closeTimerRef = useRef(null);

  const updateScrollEdges = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const remaining = list.scrollHeight - list.clientHeight;
    list.dataset.scrollable = String(remaining > 1);
    list.dataset.scrollStart = String(list.scrollTop > 1);
    list.dataset.scrollEnd = String(remaining - list.scrollTop > 1);
  }, []);

  // Auto-focus search input and lock background scroll while popup is open
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
      updateScrollEdges();
    });

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = prevOverflow;
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [updateScrollEdges]);

  // Track visualViewport for mobile browsers where keyboard overlays the page
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) {
      return undefined;
    }

    const vv = window.visualViewport;
    let raf = 0;

    function syncViewport() {
      raf = 0;
      const height = Math.round(vv.height);
      const offsetTop = Math.max(0, Math.round(vv.offsetTop));
      setViewportStyle({
        height: `${height}px`,
        top: `${offsetTop}px`,
        bottom: "auto",
      });
    }

    function schedule() {
      if (!raf) raf = window.requestAnimationFrame(syncViewport);
    }

    schedule();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
    };
  }, []);

  const requestClose = useCallback(() => {
    if (closing) return;
    inputRef.current?.blur();
    onQueryChange?.(query);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      onClose();
      return;
    }

    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 220);
  }, [closing, onClose, onQueryChange, query]);

  useBackHandler(true, () => {
    requestClose();
    return true;
  });

  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const trimmed = query.trim().toLowerCase();
  const basePool =
    selectedCategoryId !== "all"
      ? exercises.filter((ex) =>
          (ex.categoryIds ?? []).includes(selectedCategoryId)
        )
      : exercises;

  const filtered = trimmed
    ? basePool.filter((ex) => {
        if (ex.name.toLowerCase().includes(trimmed)) return true;
        return (ex.categoryIds ?? []).some((cid) =>
          (categoryMap.get(cid) ?? "").toLowerCase().includes(trimmed)
        );
      })
    : mode === "library" || selectedCategoryId !== "all"
    ? basePool
    : [];

  const exactMatchExists =
    trimmed.length > 0 &&
    exercises.some((ex) => ex.name.trim().toLowerCase() === trimmed);

  useEffect(() => {
    const frame = window.requestAnimationFrame(updateScrollEdges);
    return () => window.cancelAnimationFrame(frame);
  }, [filtered.length, trimmed, selectedCategoryId, updateScrollEdges]);

  function handleChange(nextValue) {
    setQuery(nextValue);
    onQueryChange?.(nextValue);
  }

  function handleClear() {
    setQuery("");
    onQueryChange?.("");
    inputRef.current?.focus({ preventScroll: true });
  }

  function handlePick(exercise) {
    if (mode === "picker" && usedExerciseIds.includes(exercise.id)) return;
    inputRef.current?.blur();
    onSelectExercise?.(exercise);
    requestClose();
  }

  function handleCreate() {
    const cleanName = query.trim();
    if (!cleanName) return;
    inputRef.current?.blur();
    onCreateExercise?.(cleanName);
    setQuery("");
    onQueryChange?.("");
    requestClose();
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`lg-search-overlay ${closing ? "is-closing" : ""}`}
      style={viewportStyle ?? undefined}
      role="presentation"
      onClick={requestClose}
    >
      <div
        className={`lg-search-panel lg-glass-material ${closing ? "is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lg-search-handle" aria-hidden="true" />

        <div className="lg-search-head">
          <div className="lg-search-head-copy">
            <span className="eyebrow">
              {mode === "picker" ? "ADD TO WORKOUT" : "EXERCISE LIBRARY"}
            </span>
            <h2>{title}</h2>
          </div>
          <button
            type="button"
            className="lg-close-btn"
            onClick={requestClose}
            aria-label="Close search"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Liquid Glass Search Input — pinned at top, never covered by keyboard */}
        <div className="lg-search-field lg-glass-field">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            type="search"
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="search"
            placeholder={placeholder}
            value={query}
            onChange={(e) => handleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                if (query) {
                  handleClear();
                } else {
                  requestClose();
                }
              } else if (e.key === "Enter" && trimmed && !exactMatchExists && onCreateExercise) {
                e.preventDefault();
                handleCreate();
              }
            }}
            aria-label={placeholder}
          />
          {query && (
            <button
              type="button"
              className="lg-clear-btn"
              onClick={handleClear}
              aria-label="Clear search"
            >
              <Icon name="close" size={15} />
            </button>
          )}
        </div>

        {mode === "picker" && typeof onChangePickerSets === "function" && (
          <div className="lg-sets-row">
            <span className="lg-sets-label">Sets to add</span>
            <div className="set-stepper">
              <button
                type="button"
                onClick={() => onChangePickerSets(Math.max(1, pickerSets - 1))}
                disabled={pickerSets <= 1}
                aria-label="Decrease sets to add"
              >
                −
              </button>
              <strong>{pickerSets}</strong>
              <button
                type="button"
                onClick={() => onChangePickerSets(Math.min(20, pickerSets + 1))}
                disabled={pickerSets >= 20}
                aria-label="Increase sets to add"
              >
                +
              </button>
            </div>
          </div>
        )}

        {categories.length > 0 && (
          <div className="lg-cat-filter-row" role="tablist" aria-label="Filter by category">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategoryId === "all"}
              className={`lg-cat-chip ${selectedCategoryId === "all" ? "active" : ""}`}
              onClick={() => setSelectedCategoryId("all")}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategoryId === cat.id}
                className={`lg-cat-chip ${selectedCategoryId === cat.id ? "active" : ""}`}
                onClick={() => setSelectedCategoryId(cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {/* Scrollable results with edge fade masks */}
        <div
          className="lg-search-results"
          ref={listRef}
          onScroll={updateScrollEdges}
          role="region"
          aria-live="polite"
        >
          {mode === "picker" && !trimmed && selectedCategoryId === "all" ? (
            <p className="lg-empty-hint">
              Start typing an exercise name or pick a body-part category above.
            </p>
          ) : (
            <>
              {filtered.map((exercise) => {
                const alreadyAdded =
                  mode === "picker" && usedExerciseIds.includes(exercise.id);
                const catNames = (exercise.categoryIds ?? [])
                  .map((cid) => categoryMap.get(cid))
                  .filter(Boolean);
                return (
                  <button
                    key={exercise.id}
                    type="button"
                    disabled={alreadyAdded}
                    className={`lg-result-row ${alreadyAdded ? "is-added" : ""}`}
                    onClick={() => handlePick(exercise)}
                  >
                    <span className="lg-result-main">
                      <span className="lg-result-name">{exercise.name}</span>
                      {catNames.length > 0 && (
                        <span className="lg-result-cats">
                          {catNames.slice(0, 3).join(" · ")}
                        </span>
                      )}
                    </span>
                    {mode === "picker" ? (
                      alreadyAdded ? (
                        <span className="added-tag">
                          <Icon name="check" size={13} /> Added
                        </span>
                      ) : (
                        <span className="add-tag">
                          <Icon name="plus" size={14} /> Add ({pickerSets})
                        </span>
                      )
                    ) : (
                      <span className="lg-result-action">
                        <Icon name="edit" size={15} />
                      </span>
                    )}
                  </button>
                );
              })}

              {trimmed && !exactMatchExists && onCreateExercise && (
                <button
                  type="button"
                  className="lg-result-row lg-create-row"
                  onClick={handleCreate}
                >
                  <span>
                    {mode === "picker"
                      ? `Create "${query.trim()}" & add (${pickerSets} ${
                          pickerSets === 1 ? "set" : "sets"
                        })`
                      : `Add "${query.trim()}" to library`}
                  </span>
                  <Icon name="plus" size={16} />
                </button>
              )}

              {filtered.length === 0 && !onCreateExercise && (
                <p className="lg-empty-hint">
                  No exercises match &ldquo;{query.trim()}&rdquo;.
                </p>
              )}

              {mode === "library" && exercises.length === 0 && !trimmed && (
                <p className="lg-empty-hint">
                  No saved exercises yet. Type a name above to add your first one.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
