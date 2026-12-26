export const DEFAULT_CATEGORIES = [
  { id: "cat-chest", name: "Chest", isCustom: false },
  { id: "cat-back", name: "Back", isCustom: false },
  { id: "cat-shoulders", name: "Shoulders", isCustom: false },
  { id: "cat-biceps", name: "Biceps", isCustom: false },
  { id: "cat-triceps", name: "Triceps", isCustom: false },
  { id: "cat-forearms", name: "Forearms", isCustom: false },
  { id: "cat-legs", name: "Legs", isCustom: false },
  { id: "cat-glutes", name: "Glutes", isCustom: false },
  { id: "cat-core", name: "Core / Abs", isCustom: false },
  { id: "cat-cardio", name: "Cardio", isCustom: false },
  { id: "cat-full-body", name: "Full Body", isCustom: false },
  { id: "cat-mobility", name: "Mobility and Stretching", isCustom: false },
];

const KEYWORD_RULES = [
  {
    id: "cat-chest",
    words: [
      "bench",
      "chest",
      "pec",
      "peck",
      "fly",
      "flye",
      "push-up",
      "pushup",
      "push up",
      "incline press",
      "decline press",
      "dip",
    ],
  },
  {
    id: "cat-back",
    words: [
      "row",
      "pull-up",
      "pullup",
      "pull up",
      "pulldown",
      "lat ",
      "chin-up",
      "chinup",
      "deadlift",
      "shrug",
      "back",
      "t-bar",
    ],
  },
  {
    id: "cat-shoulders",
    words: [
      "shoulder",
      "overhead press",
      "military press",
      "lateral raise",
      "front raise",
      "rear delt",
      "face pull",
      "arnold",
      "upright row",
      "incline dumbbell press",
      "incline press",
      "incline db press",
    ],
  },
  {
    id: "cat-biceps",
    words: [
      "bicep",
      "curl",
      "hammer",
      "preacher",
      "concentration",
      "chin-up",
      "chinup",
    ],
  },
  {
    id: "cat-triceps",
    words: [
      "tricep",
      "pushdown",
      "skull crusher",
      "skullcrusher",
      "overhead extension",
      "dip",
      "close grip",
      "kickback",
      "bench press",
      "incline dumbbell press",
      "incline db press",
    ],
  },
  {
    id: "cat-forearms",
    words: ["forearm", "wrist", "grip", "farmer", "reverse curl"],
  },
  {
    id: "cat-legs",
    words: [
      "squat",
      "leg press",
      "leg curl",
      "leg extension",
      "lunge",
      "calf",
      "hamstring",
      "quad",
      "step-up",
      "step up",
      "romanian deadlift",
      "rdl",
      "hack squat",
      "bulgarian",
    ],
  },
  {
    id: "cat-glutes",
    words: [
      "glute",
      "hip thrust",
      "bridge",
      "romanian deadlift",
      "rdl",
      "bulgarian",
      "kickback",
      "abduction",
    ],
  },
  {
    id: "cat-core",
    words: [
      "ab ",
      "abs",
      "core",
      "plank",
      "crunch",
      "leg raise",
      "russian twist",
      "woodchop",
      "sit-up",
      "situp",
      "hang",
      "wheel",
    ],
  },
  {
    id: "cat-cardio",
    words: [
      "run",
      "jog",
      "sprint",
      "cycle",
      "bike",
      "treadmill",
      "elliptical",
      "stair",
      "jump rope",
      "skipping",
      "rowing machine",
      "hiit",
      "walk",
      "cardio",
    ],
  },
  {
    id: "cat-full-body",
    words: [
      "burpee",
      "clean",
      "snatch",
      "thruster",
      "kettlebell swing",
      "turkish get",
      "full body",
      "man maker",
    ],
  },
  {
    id: "cat-mobility",
    words: [
      "stretch",
      "mobility",
      "yoga",
      "foam roll",
      "warm up",
      "warmup",
      "cooldown",
      "cool down",
      "dislocate",
      "thoracic",
    ],
  },
];

export function createDefaultCategories() {
  return DEFAULT_CATEGORIES.map((cat) => ({ ...cat }));
}

export function inferCategoriesForExercise(name) {
  const normalized = ` ${String(name ?? "").toLowerCase().trim()} `;
  if (!normalized.trim()) return [];

  const matched = [];
  for (const rule of KEYWORD_RULES) {
    if (rule.words.some((word) => normalized.includes(word))) {
      matched.push(rule.id);
    }
  }
  return matched;
}

/**
 * Safely migrates existing stored/imported data so categories and
 * exercise.categoryIds exist without losing or overwriting user assignments.
 */
export function migrateCategoriesData(data) {
  if (!data || typeof data !== "object") return data;

  const hasCategories =
    Array.isArray(data.categories) && data.categories.length > 0;
  const categories = hasCategories
    ? data.categories
    : createDefaultCategories();

  const validIds = new Set(categories.map((c) => c.id));
  let exercisesChanged = false;
  const nextExercises = {};

  for (const [id, ex] of Object.entries(data.exercises ?? {})) {
    if (!ex) continue;

    if (Array.isArray(ex.categoryIds)) {
      const filtered = ex.categoryIds.filter((cid) => validIds.has(cid));
      if (filtered.length !== ex.categoryIds.length) {
        exercisesChanged = true;
        nextExercises[id] = { ...ex, categoryIds: filtered };
      } else {
        nextExercises[id] = ex;
      }
    } else {
      exercisesChanged = true;
      nextExercises[id] = {
        ...ex,
        categoryIds: inferCategoriesForExercise(ex.name).filter((cid) =>
          validIds.has(cid)
        ),
      };
    }
  }

  if (hasCategories && !exercisesChanged) {
    return data;
  }

  return {
    ...data,
    categories,
    exercises: nextExercises,
  };
}
