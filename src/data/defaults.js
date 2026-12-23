
export const STORAGE_KEY = "form-fitness-data";
export const DATA_VERSION = 1;

const defaultExercises = [
  { id: "ex-bench-press", name: "Bench Press", plannedSets: 3 },
  { id: "ex-incline-db-press", name: "Incline Dumbbell Press", plannedSets: 3 },
  { id: "ex-shoulder-press", name: "Shoulder Press", plannedSets: 3 },
  { id: "ex-lateral-raises", name: "Lateral Raises", plannedSets: 3 },
  { id: "ex-triceps-pushdown", name: "Triceps Pushdown", plannedSets: 3 },

  { id: "ex-lat-pulldown", name: "Lat Pulldown", plannedSets: 3 },
  { id: "ex-seated-cable-row", name: "Seated Cable Row", plannedSets: 3 },
  { id: "ex-face-pulls", name: "Face Pulls", plannedSets: 3 },
  { id: "ex-dumbbell-curls", name: "Dumbbell Curls", plannedSets: 3 },

  { id: "ex-squats", name: "Squats", plannedSets: 3 },
  { id: "ex-romanian-deadlift", name: "Romanian Deadlift", plannedSets: 3 },
  { id: "ex-leg-press", name: "Leg Press", plannedSets: 3 },
  { id: "ex-leg-curls", name: "Leg Curls", plannedSets: 3 },
  { id: "ex-calf-raises", name: "Calf Raises", plannedSets: 3 },
];

export function createDefaultData() {
  const exercises = Object.fromEntries(
    defaultExercises.map((exercise) => [
      exercise.id,
      { ...exercise },
    ])
  );

  const workouts = {
    "workout-push": {
      id: "workout-push",
      name: "Push Day",
      exerciseIds: [
        "ex-bench-press",
        "ex-incline-db-press",
        "ex-shoulder-press",
        "ex-lateral-raises",
        "ex-triceps-pushdown",
      ],
    },
    "workout-pull": {
      id: "workout-pull",
      name: "Pull Day",
      exerciseIds: [
        "ex-lat-pulldown",
        "ex-seated-cable-row",
        "ex-face-pulls",
        "ex-dumbbell-curls",
      ],
    },
    "workout-legs": {
      id: "workout-legs",
      name: "Leg Day",
      exerciseIds: [
        "ex-squats",
        "ex-romanian-deadlift",
        "ex-leg-press",
        "ex-leg-curls",
        "ex-calf-raises",
      ],
    },
    "workout-upper": {
      id: "workout-upper",
      name: "Upper Body",
      exerciseIds: [
        "ex-bench-press",
        "ex-lat-pulldown",
        "ex-shoulder-press",
        "ex-seated-cable-row",
      ],
    },
    "workout-lower": {
      id: "workout-lower",
      name: "Lower Body",
      exerciseIds: [
        "ex-squats",
        "ex-romanian-deadlift",
        "ex-leg-press",
        "ex-calf-raises",
      ],
    },
  };

  return {
    version: DATA_VERSION,
    exercises,
    workouts,
    schedule: [
      "workout-push",
      "workout-pull",
      "workout-legs",
      null,
      "workout-upper",
      "workout-lower",
      null,
    ],
    sessions: [],
    lastPerformance: {},
    activeSession: null,
    settings: {
      theme: "dark",
      lastBackupAt: null,
    },
  };
}
