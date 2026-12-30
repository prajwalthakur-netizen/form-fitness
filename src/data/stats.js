import { getLocalDateKey, getWeekdayIndex, parseLocalDateKey } from "../utils/date.js";
import { round2 } from "./logs.js";

function addLocalDays(date, days) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function getMondayOfWeek(date) {
  const dayOffset = getWeekdayIndex(date); // Mon = 0, Sun = 6
  return addLocalDays(date, -dayOffset);
}

/**
 * Group sessionLog entries by local date key.
 * A trained day has at least one finished session with setsDone >= 1.
 */
export function buildTrainedDayMap(sessionLog = []) {
  const map = new Map();

  for (const entry of sessionLog) {
    if (!entry || !entry.date || Number(entry.setsDone ?? 0) < 1) continue;
    const existing = map.get(entry.date);
    if (!existing) {
      map.set(entry.date, {
        date: entry.date,
        workouts: [entry.workoutName || "Workout"],
        volume: round2(entry.volume ?? 0),
        setsDone: Number(entry.setsDone ?? 0),
        sessionsCount: 1,
      });
    } else {
      existing.workouts.push(entry.workoutName || "Workout");
      existing.volume = round2(existing.volume + round2(entry.volume ?? 0));
      existing.setsDone += Number(entry.setsDone ?? 0);
      existing.sessionsCount += 1;
    }
  }

  return map;
}

/**
 * Compute Feature 3: Consistency (12-week GitHub-style grid + streaks + avg).
 */
export function computeConsistencyStats(
  sessionLog = [],
  schedule = [],
  today = new Date()
) {
  const todayLocal = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayKey = getLocalDateKey(todayLocal);
  const currentWeekMonday = getMondayOfWeek(todayLocal);
  const currentWeekKey = getLocalDateKey(currentWeekMonday);

  const weeklyGoal = Array.isArray(schedule)
    ? schedule.filter((id) => Boolean(id)).length
    : 0;

  const dayMap = buildTrainedDayMap(sessionLog);

  // Build 12 weeks (columns) × 7 days (Mon–Sun rows) ending with current week
  const weeks = [];
  const startMonday = addLocalDays(currentWeekMonday, -11 * 7);

  for (let w = 0; w < 12; w += 1) {
    const weekMonday = addLocalDays(startMonday, w * 7);
    const weekKey = getLocalDateKey(weekMonday);
    const days = [];

    for (let d = 0; d < 7; d += 1) {
      const cellDate = addLocalDays(weekMonday, d);
      const dateKey = getLocalDateKey(cellDate);
      const info = dayMap.get(dateKey) ?? null;

      days.push({
        date: dateKey,
        dayOfWeek: d, // 0 = Mon, 6 = Sun
        trained: Boolean(info),
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey,
        info,
      });
    }

    // Label month at top when this week contains the 1st of a month or is the first col
    const firstOfMonth = days.find((cell) => {
      const parsed = parseLocalDateKey(cell.date);
      return parsed && parsed.getDate() === 1;
    });
    let monthLabel = "";
    if (w === 0) {
      const parsed = parseLocalDateKey(days[0].date);
      monthLabel = parsed
        ? parsed.toLocaleDateString("en-IN", { month: "short" })
        : "";
    } else if (firstOfMonth) {
      const parsed = parseLocalDateKey(firstOfMonth.date);
      monthLabel = parsed
        ? parsed.toLocaleDateString("en-IN", { month: "short" })
        : "";
    }

    weeks.push({
      weekKey,
      monthLabel,
      days,
    });
  }

  // Group trained days count per Monday-keyed week across all history
  const weekCounts = new Map();
  for (const dateKey of dayMap.keys()) {
    const d = parseLocalDateKey(dateKey);
    if (!d) continue;
    const wk = getLocalDateKey(getMondayOfWeek(d));
    weekCounts.set(wk, (weekCounts.get(wk) ?? 0) + 1);
  }

  const thisWeekCount = weekCounts.get(currentWeekKey) ?? 0;

  // Weekly streaks (only meaningful when weeklyGoal >= 1)
  let currentStreak = 0;
  let bestStreak = 0;

  if (weeklyGoal > 0) {
    // Determine earliest week to scan for best streak
    const allWeekKeys = Array.from(weekCounts.keys()).sort();
    const earliestWeek =
      allWeekKeys.length > 0
        ? parseLocalDateKey(allWeekKeys[0])
        : currentWeekMonday;

    let running = 0;
    let cursor = new Date(earliestWeek.getTime());
    while (cursor <= currentWeekMonday) {
      const wk = getLocalDateKey(cursor);
      const count = weekCounts.get(wk) ?? 0;
      const isCurrent = wk === currentWeekKey;

      if (count >= weeklyGoal) {
        running += 1;
        if (running > bestStreak) bestStreak = running;
      } else if (!isCurrent) {
        running = 0;
      }
      cursor = addLocalDays(cursor, 7);
    }

    // Current streak: count backwards from last completed week,
    // then +1 if current week has already hit the goal
    if (thisWeekCount >= weeklyGoal) {
      currentStreak = 1;
    }
    let back = addLocalDays(currentWeekMonday, -7);
    while (back >= earliestWeek) {
      const wk = getLocalDateKey(back);
      if ((weekCounts.get(wk) ?? 0) >= weeklyGoal) {
        currentStreak += 1;
        back = addLocalDays(back, -7);
      } else {
        break;
      }
    }
  }

  // Average trained days per week over the last 8 weeks (ending this week? Use last 8 completed + current? Last 8 calendar weeks ending today's week)
  let totalLast8 = 0;
  for (let i = 0; i < 8; i += 1) {
    const wk = getLocalDateKey(addLocalDays(currentWeekMonday, -i * 7));
    totalLast8 += weekCounts.get(wk) ?? 0;
  }
  const avgPerWeek = Math.round((totalLast8 / 8) * 10) / 10;

  return {
    weeks,
    weeklyGoal,
    thisWeekCount,
    currentStreak,
    bestStreak,
    avgPerWeek,
    dayMap,
  };
}

function formatWeekShortLabel(mondayDate) {
  return mondayDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function formatWeekRangeLabel(mondayDate) {
  const sunday = addLocalDays(mondayDate, 6);
  const start = mondayDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
  const end = sunday.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
  return `${start} – ${end}`;
}

/**
 * Compute Feature 4: Weekly volume bars + 4-week moving average over completed weeks.
 */
export function computeWeeklyVolumeSeries(
  sessionLog = [],
  weeksCount = 8,
  today = new Date()
) {
  const todayLocal = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const currentWeekMonday = getMondayOfWeek(todayLocal);
  const currentWeekKey = getLocalDateKey(currentWeekMonday);

  // Aggregate volume, workouts, and sets per Monday-keyed week
  const byWeek = new Map();
  for (const entry of sessionLog) {
    if (!entry || !entry.date || Number(entry.setsDone ?? 0) < 1) continue;
    const d = parseLocalDateKey(entry.date);
    if (!d) continue;
    const wk = getLocalDateKey(getMondayOfWeek(d));
    const existing = byWeek.get(wk) ?? { volume: 0, workouts: 0, sets: 0 };
    existing.volume = round2(existing.volume + round2(entry.volume ?? 0));
    existing.workouts += 1;
    existing.sets += Number(entry.setsDone ?? 0);
    byWeek.set(wk, existing);
  }

  // Pull 3 extra prior completed weeks so the 4-week moving average starts cleanly
  const totalSpan = weeksCount + 3;
  const startMonday = addLocalDays(currentWeekMonday, -(totalSpan - 1) * 7);
  const extended = [];

  for (let i = 0; i < totalSpan; i += 1) {
    const monday = addLocalDays(startMonday, i * 7);
    const weekKey = getLocalDateKey(monday);
    const data = byWeek.get(weekKey) ?? { volume: 0, workouts: 0, sets: 0 };
    const isCurrent = weekKey === currentWeekKey;

    extended.push({
      weekKey,
      label: isCurrent ? "So far" : formatWeekShortLabel(monday),
      rangeLabel: isCurrent
        ? `${formatWeekRangeLabel(monday)} (so far)`
        : formatWeekRangeLabel(monday),
      volume: round2(data.volume),
      workouts: data.workouts,
      sets: data.sets,
      isCurrent,
      avg4w: null,
    });
  }

  // 4-week moving average over completed weeks only, starting at the 4th completed week
  let completedSeen = 0;
  for (let i = 0; i < extended.length; i += 1) {
    if (extended[i].isCurrent) continue;
    completedSeen += 1;
    if (completedSeen >= 4 && i >= 3) {
      const sum =
        extended[i].volume +
        extended[i - 1].volume +
        extended[i - 2].volume +
        extended[i - 3].volume;
      extended[i].avg4w = round2(sum / 4);
    }
  }

  const series = extended.slice(3);

  // Header comparisons: last completed week vs week before, and current week vs last completed
  const lastCompleted = series.length >= 2 ? series[series.length - 2] : null;
  const weekBefore = series.length >= 3 ? series[series.length - 3] : null;
  const currentWeek = series.length >= 1 ? series[series.length - 1] : null;

  let wowPct = null;
  if (lastCompleted && weekBefore && weekBefore.volume > 0) {
    wowPct = Math.round(
      ((lastCompleted.volume - weekBefore.volume) / weekBefore.volume) * 100
    );
  }

  let currentVsLastPct = null;
  if (currentWeek && lastCompleted && lastCompleted.volume > 0) {
    currentVsLastPct = Math.round(
      (currentWeek.volume / lastCompleted.volume) * 100
    );
  }

  return {
    series,
    lastCompleted,
    weekBefore,
    currentWeek,
    wowPct,
    currentVsLastPct,
  };
}

export function formatShortVolume(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num <= 0) return "0";
  if (num >= 1000) {
    const k = num / 1000;
    return `${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}k`;
  }
  return String(Math.round(num));
}
