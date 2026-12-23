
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
