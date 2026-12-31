import { createDefaultCategories } from "./categories";

export const STORAGE_KEY = "form-fitness-data";
export const DATA_VERSION = 2;

const starterExercises = [
  { id: "ex-bench-press", name: "Bench Press", categoryIds: ["cat-chest", "cat-triceps"] },
  { id: "ex-incline-db-press", name: "Incline Dumbbell Press", categoryIds: ["cat-chest", "cat-shoulders", "cat-triceps"] },
  { id: "ex-shoulder-press", name: "Shoulder Press", categoryIds: ["cat-shoulders", "cat-triceps"] },
  { id: "ex-lateral-raises", name: "Lateral Raises", categoryIds: ["cat-shoulders"] },
  { id: "ex-triceps-pushdown", name: "Triceps Pushdown", categoryIds: ["cat-triceps"] },

  { id: "ex-lat-pulldown", name: "Lat Pulldown", categoryIds: ["cat-back", "cat-biceps"] },
  { id: "ex-seated-cable-row", name: "Seated Cable Row", categoryIds: ["cat-back", "cat-biceps"] },
  { id: "ex-face-pulls", name: "Face Pulls", categoryIds: ["cat-shoulders", "cat-back"] },
  { id: "ex-dumbbell-curls", name: "Dumbbell Curls", categoryIds: ["cat-biceps"] },

  { id: "ex-squats", name: "Squats", categoryIds: ["cat-legs", "cat-glutes"] },
  { id: "ex-romanian-deadlift", name: "Romanian Deadlift", categoryIds: ["cat-legs", "cat-glutes", "cat-back"] },
  { id: "ex-leg-press", name: "Leg Press", categoryIds: ["cat-legs", "cat-glutes"] },
  { id: "ex-leg-curls", name: "Leg Curls", categoryIds: ["cat-legs"] },
  { id: "ex-calf-raises", name: "Calf Raises", categoryIds: ["cat-legs"] },
];

export function createEmptyData() {
  return {
    version: DATA_VERSION,
    categories: createDefaultCategories(),
    exercises: {},
    workouts: {},
    schedule: [null, null, null, null, null, null, null],
    sessions: [],
    sessionLog: [],
    exerciseLog: [],
    lastPerformance: {},
    activeSession: null,
    settings: {
      theme: "dark",
      lastBackupAt: null,
      lastBackupReminderAt: null,
      lastChartExerciseId: null,
    },
  };
}

export function createStarterSplitData() {
  const exercises = Object.fromEntries(
    starterExercises.map((exercise) => [exercise.id, { ...exercise }])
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
      exerciseSets: {
        "ex-bench-press": 3,
        "ex-incline-db-press": 3,
        "ex-shoulder-press": 3,
        "ex-lateral-raises": 3,
        "ex-triceps-pushdown": 3,
      },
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
      exerciseSets: {
        "ex-lat-pulldown": 3,
        "ex-seated-cable-row": 3,
        "ex-face-pulls": 3,
        "ex-dumbbell-curls": 3,
      },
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
      exerciseSets: {
        "ex-squats": 3,
        "ex-romanian-deadlift": 3,
        "ex-leg-press": 3,
        "ex-leg-curls": 3,
        "ex-calf-raises": 3,
      },
    },
  };

  return {
    categories: createDefaultCategories(),
    exercises,
    workouts,
    schedule: [
      "workout-push",
      "workout-pull",
      "workout-legs",
      null,
      "workout-push",
      "workout-pull",
      null,
    ],
  };
}

export function createDefaultData() {
  return createEmptyData();
}
