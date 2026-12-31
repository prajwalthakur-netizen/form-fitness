
export function parseWeight(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0
      ? Math.round(value * 100) / 100
      : null;
  }

  const normalized = String(value ?? "").trim().replace(",", ".");

  if (!normalized || !/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }

  const number = Number(normalized);

  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function parseReps(value) {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }

  const normalized = String(value ?? "").trim();

  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const number = Number(normalized);

  return Number.isSafeInteger(number) ? number : null;
}

export function formatWeight(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "";
  return String(Math.round(num * 100) / 100);
}

/**
 * Shared single source of truth for live-workout set validity.
 * - Weight: finite number >= 0 (typed "0" counts; empty does not; comma decimal allowed; up to 2 decimals)
 * - Reps: whole integer >= 1
 * Never uses truthiness checks so 0 is handled accurately.
 */
export function evaluateSetRow(setItem) {
  const rawWeight = setItem?.weight;
  const rawReps = setItem?.reps;
  const weightText = String(rawWeight ?? "").trim();
  const repsText = String(rawReps ?? "").trim();

  const hasWeight = weightText !== "";
  const hasReps = repsText !== "";

  if (!hasWeight && !hasReps) {
    return { status: "empty", weight: null, reps: null };
  }

  if (!hasWeight || !hasReps) {
    return { status: "incomplete", weight: null, reps: null };
  }

  const weight = parseWeight(weightText);
  const reps = parseReps(repsText);

  if (weight === null || reps === null || reps < 1) {
    return { status: "incomplete", weight: null, reps: null };
  }

  return { status: "complete", weight, reps };
}
