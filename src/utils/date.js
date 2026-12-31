
export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function getWeekdayIndex(date = new Date()) {
  // Monday = 0, Sunday = 6
  return (date.getDay() + 6) % 7;
}

export function getRecentDateCutoff(date = new Date()) {
  const cutoff = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );

  cutoff.setDate(cutoff.getDate() - 34);

  return getLocalDateKey(cutoff);
}

export function parseLocalDateKey(dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return null;
  }

  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

export function getWeekStart(dateStr) {
  const date = parseLocalDateKey(dateStr);
  if (!date) return null;

  const dayOffset = getWeekdayIndex(date); // Monday = 0, Sunday = 6
  date.setDate(date.getDate() - dayOffset);
  return getLocalDateKey(date);
}

export function formatDate(dateKey) {
  const date = parseLocalDateKey(dateKey);
  if (!date) {
    return "Unknown date";
  }

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function getWeekdayName(index) {
  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ];

  return days[index] ?? "Unknown";
}

export function formatDaysAgo(isoString) {
  if (!isoString) return "Never";

  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return "Never";

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const thenStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const diffDays = Math.max(
    0,
    Math.round((todayStart - thenStart) / (1000 * 60 * 60 * 24))
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "1 day ago";
  return `${diffDays} days ago`;
}

export function formatLongDate(date = new Date()) {
  return date.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function formatDuration(startedAt, finishedAt) {
  if (!startedAt || !finishedAt) return "";
  const start = new Date(startedAt).getTime();
  const end = new Date(finishedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return "";
  }

  const totalMinutes = Math.round((end - start) / 60000);
  if (totalMinutes < 1) return "< 1 min";
  if (totalMinutes < 60) return `${totalMinutes} min`;

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}
