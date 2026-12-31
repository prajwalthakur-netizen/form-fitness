export const DEFAULT_LIBRARY_EXERCISES = [
  // Chest
  { name: "Bench Press", categoryId: "cat-chest" },
  { name: "Incline Chest Press", categoryId: "cat-chest" },
  { name: "Pec Deck Flys", categoryId: "cat-chest" },
  { name: "Cable Flys", categoryId: "cat-chest" },

  // Back
  { name: "Lat Pulldown", categoryId: "cat-back" },
  { name: "Cable Rows", categoryId: "cat-back" },
  { name: "Wide Grip Rows", categoryId: "cat-back" },

  // Shoulders
  { name: "Lateral Raises", categoryId: "cat-shoulders" },
  { name: "Shoulder Press", categoryId: "cat-shoulders" },
  { name: "Rear Delt Flys", categoryId: "cat-shoulders" },

  // Biceps
  { name: "Bicep Curls", categoryId: "cat-biceps" },
  { name: "Preacher Curls", categoryId: "cat-biceps" },

  // Triceps
  { name: "Triceps Press", categoryId: "cat-triceps" },
  { name: "Triceps Extension", categoryId: "cat-triceps" },

  // Forearms
  { name: "Forearm Curls", categoryId: "cat-forearms" },
  { name: "Upper Forearm Curls", categoryId: "cat-forearms" },

  // Legs
  { name: "Leg Press", categoryId: "cat-legs" },
  { name: "Squats", categoryId: "cat-legs" },
  { name: "Leg Extensions", categoryId: "cat-legs" },
  { name: "Leg Curls", categoryId: "cat-legs" },
  { name: "Romanian Deadlifts", categoryId: "cat-legs" },
  { name: "Calf Raises", categoryId: "cat-legs" },

  // Core / Abs
  { name: "Abs Crunches", categoryId: "cat-core" },
];

function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Safely seeds missing default exercises into their respective categories.
 * - Matches case-insensitively against existing exercises.
 * - Never overwrites existing custom exercises, history, or lastPerformance.
 * - Never creates duplicates on subsequent launches.
 */
export function seedDefaultExercisesData(data) {
  if (!data || typeof data !== "object") return data;

  const existingExercises = data.exercises ?? {};
  const existingNames = new Set(
    Object.values(existingExercises)
      .filter(Boolean)
      .map((ex) => String(ex.name ?? "").trim().toLowerCase())
  );

  const validCategoryIds = new Set(
    (data.categories ?? []).map((cat) => cat.id)
  );

  let changed = false;
  const nextExercises = { ...existingExercises };

  for (const item of DEFAULT_LIBRARY_EXERCISES) {
    const key = item.name.trim().toLowerCase();
    if (existingNames.has(key)) continue;

    // Preserve previous history link if this exercise name exists in lastPerformance
    const historyMatch = Object.values(data.lastPerformance ?? {}).find(
      (rec) =>
        rec?.exerciseId &&
        String(rec?.name ?? "").trim().toLowerCase() === key
    );

    const id = historyMatch?.exerciseId || `ex-default-${slugify(item.name)}`;
    if (nextExercises[id]) continue;

    nextExercises[id] = {
      id,
      name: item.name,
      categoryIds: validCategoryIds.has(item.categoryId)
        ? [item.categoryId]
        : [],
      unit: data.lastPerformance?.[id]?.unit ?? "kg",
    };
    existingNames.add(key);
    changed = true;
  }

  if (!changed) {
    return data;
  }

  return {
    ...data,
    exercises: nextExercises,
  };
}
