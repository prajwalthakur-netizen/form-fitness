import { getLocalDateKey, parseLocalDateKey } from "../utils/date.js";

export function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

export function isEligibleSet(set) {
  if (!set) return false;
  const weight = Number(set.weight);
  const reps = Number(set.reps);
  return (
    Number.isFinite(weight) &&
    Number.isFinite(reps) &&
    weight >= 0 &&
    reps >= 1
  );
}

/**
 * Estimated 1RM using Epley formula.
 * Only sets of 1 to 12 reps qualify; higher reps overestimate.
 * Returns null if the set does not qualify.
 */
export function calculateE1RM(weight, reps) {
  const w = Number(weight);
  const r = Number(reps);
  if (!Number.isFinite(w) || !Number.isFinite(r) || w < 0 || r < 1 || r > 12) {
    return null;
  }
  if (r === 1) {
    return round2(w);
  }
  return round2(w * (1 + r / 30));
}

export function computeDurationMin(startedAt, finishedAt) {
  if (!startedAt || !finishedAt) return 0;
  const start = new Date(startedAt).getTime();
  const end = new Date(finishedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return 0;
  }
  return Math.round((end - start) / 60000);
}

/**
 * Build permanent sessionLog and exerciseLog summary entries
 * from a finished session object.
 * Returns null if the session was skipped or has no eligible sets.
 */
export function buildSessionSummaries(session) {
  if (!session || !session.id || !session.date || session.status === "skipped") {
    return null;
  }

  const exerciseLogsMap = session.exerciseLogs ?? {};
  const exerciseEntries = [];

  let totalSetsDone = 0;
  let totalVolume = 0;

  for (const [exerciseIdKey, record] of Object.entries(exerciseLogsMap)) {
    if (!record || record.skipped) continue;

    const rawSets = Array.isArray(record.sets) ? record.sets : [];
    const eligibleSets = rawSets.filter(isEligibleSet);
    if (eligibleSets.length === 0) continue;

    const exerciseId = record.exerciseId ?? exerciseIdKey;
    let volume = 0;
    let topWeight = -1;
    let topWeightReps = 0;
    let maxReps = 0;
    let bestE1rm = null;
    let e1rmWeight = null;
    let e1rmReps = null;

    for (const set of eligibleSets) {
      const w = round2(set.weight);
      const r = Math.floor(Number(set.reps));
      volume += w * r;

      if (w > topWeight) {
        topWeight = w;
        topWeightReps = r;
      } else if (w === topWeight && r > topWeightReps) {
        topWeightReps = r;
      }

      if (r > maxReps) {
        maxReps = r;
      }

      const setE1rm = calculateE1RM(w, r);
      if (setE1rm !== null && (bestE1rm === null || setE1rm > bestE1rm)) {
        bestE1rm = setE1rm;
        e1rmWeight = w;
        e1rmReps = r;
      }
    }

    const roundedVolume = round2(volume);
    const setsDone = eligibleSets.length;

    totalSetsDone += setsDone;
    totalVolume += roundedVolume;

    exerciseEntries.push({
      sessionId: session.id,
      date: session.date,
      exerciseId,
      name: record.name ?? "Exercise",
      topWeight: round2(topWeight < 0 ? 0 : topWeight),
      topWeightReps,
      maxReps,
      volume: roundedVolume,
      e1rm: bestE1rm,
      e1rmWeight,
      e1rmReps,
      setsDone,
    });
  }

  if (exerciseEntries.length === 0) {
    return null;
  }

  const sessionEntry = {
    sessionId: session.id,
    date: session.date,
    workoutId: session.workoutId ?? null,
    workoutName: session.workoutName ?? "Workout",
    durationMin: computeDurationMin(session.startedAt, session.finishedAt),
    setsDone: totalSetsDone,
    volume: round2(totalVolume),
    exerciseCount: exerciseEntries.length,
  };

  return { sessionEntry, exerciseEntries };
}

/**
 * Append or replace summary log entries for a single finished session.
 * Safe when editing an existing session — replaces entries with matching sessionId.
 */
export function upsertSessionLogs(data, session) {
  const prevSessionLog = Array.isArray(data.sessionLog) ? data.sessionLog : [];
  const prevExerciseLog = Array.isArray(data.exerciseLog) ? data.exerciseLog : [];

  const filteredSessionLog = prevSessionLog.filter(
    (entry) => entry.sessionId !== session.id
  );
  const filteredExerciseLog = prevExerciseLog.filter(
    (entry) => entry.sessionId !== session.id
  );

  const built = buildSessionSummaries(session);
  if (!built) {
    return {
      sessionLog: filteredSessionLog,
      exerciseLog: filteredExerciseLog,
    };
  }

  return {
    sessionLog: [...filteredSessionLog, built.sessionEntry],
    exerciseLog: [...filteredExerciseLog, ...built.exerciseEntries],
  };
}

/**
 * Remove all summary log entries belonging to a deleted session.
 */
export function removeSessionLogs(data, sessionId) {
  const prevSessionLog = Array.isArray(data.sessionLog) ? data.sessionLog : [];
  const prevExerciseLog = Array.isArray(data.exerciseLog) ? data.exerciseLog : [];

  return {
    sessionLog: prevSessionLog.filter((entry) => entry.sessionId !== sessionId),
    exerciseLog: prevExerciseLog.filter((entry) => entry.sessionId !== sessionId),
  };
}

/**
 * Idempotent migration/backfill from existing sessions.
 * Keyed by sessionId so running it multiple times never duplicates anything.
 */
export function migrateLogsData(data, targetVersion) {
  const existingSessionLog = Array.isArray(data.sessionLog) ? data.sessionLog : [];
  const existingExerciseLog = Array.isArray(data.exerciseLog) ? data.exerciseLog : [];

  const needsVersionBump =
    typeof targetVersion === "number" && (data.version ?? 1) < targetVersion;
  const needsLogArrays =
    !Array.isArray(data.sessionLog) || !Array.isArray(data.exerciseLog);

  const seenSessionIds = new Set(existingSessionLog.map((e) => e.sessionId));
  const seenExerciseSessionIds = new Set(
    existingExerciseLog.map((e) => e.sessionId)
  );

  const newSessionEntries = [];
  const newExerciseEntries = [];

  for (const session of data.sessions ?? []) {
    if (!session || !session.id) continue;
    const hasSession = seenSessionIds.has(session.id);
    const hasExercise = seenExerciseSessionIds.has(session.id);
    if (hasSession && hasExercise) continue;

    const built = buildSessionSummaries(session);
    if (!built) continue;

    if (!hasSession) {
      newSessionEntries.push(built.sessionEntry);
      seenSessionIds.add(session.id);
    }
    if (!hasExercise) {
      newExerciseEntries.push(...built.exerciseEntries);
      seenExerciseSessionIds.add(session.id);
    }
  }

  if (
    !needsVersionBump &&
    !needsLogArrays &&
    newSessionEntries.length === 0 &&
    newExerciseEntries.length === 0
  ) {
    return data;
  }

  return {
    ...data,
    version: typeof targetVersion === "number" ? targetVersion : data.version,
    sessionLog: [...existingSessionLog, ...newSessionEntries],
    exerciseLog: [...existingExerciseLog, ...newExerciseEntries],
  };
}

/**
 * Bodyweight exercise detection:
 * If every logged topWeight for an exercise is 0, treat it as bodyweight.
 */
export function isBodyweightExercise(exerciseLog, exerciseId) {
  const entries = (exerciseLog ?? []).filter(
    (entry) => entry.exerciseId === exerciseId
  );
  if (entries.length === 0) return false;
  return entries.every((entry) => Number(entry.topWeight) === 0);
}

/**
 * Merge multiple entries for the same exercise on the same date into one point:
 * - max for topWeight (with matching topWeightReps), maxReps, and e1rm
 * - sum for volume and setsDone
 */
export function mergeExerciseLogByDate(entries) {
  const byDate = new Map();

  for (const entry of entries ?? []) {
    if (!entry || !entry.date) continue;
    const existing = byDate.get(entry.date);

    if (!existing) {
      byDate.set(entry.date, {
        ...entry,
        topWeight: round2(entry.topWeight ?? 0),
        volume: round2(entry.volume ?? 0),
        setsDone: Number(entry.setsDone ?? 0),
        maxReps: Number(entry.maxReps ?? 0),
        topWeightReps: Number(entry.topWeightReps ?? 0),
        e1rm:
          typeof entry.e1rm === "number" && Number.isFinite(entry.e1rm)
            ? round2(entry.e1rm)
            : null,
      });
      continue;
    }

    const w = round2(entry.topWeight ?? 0);
    if (w > existing.topWeight) {
      existing.topWeight = w;
      existing.topWeightReps = Number(entry.topWeightReps ?? 0);
    } else if (w === existing.topWeight) {
      existing.topWeightReps = Math.max(
        existing.topWeightReps,
        Number(entry.topWeightReps ?? 0)
      );
    }

    existing.maxReps = Math.max(existing.maxReps, Number(entry.maxReps ?? 0));
    existing.volume = round2(existing.volume + round2(entry.volume ?? 0));
    existing.setsDone += Number(entry.setsDone ?? 0);

    if (typeof entry.e1rm === "number" && Number.isFinite(entry.e1rm)) {
      const nextE1rm = round2(entry.e1rm);
      existing.e1rm =
        existing.e1rm === null ? nextE1rm : Math.max(existing.e1rm, nextE1rm);
    }
  }

  return Array.from(byDate.values()).sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );
}

export function formatE1RM(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toFixed(1);
}

export function formatVolume(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "0";
  return String(Math.round(value));
}

function isWithinLast7Days(dateStr, today = new Date()) {
  const date = parseLocalDateKey(dateStr);
  if (!date) return false;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const cutoff = new Date(start);
  cutoff.setDate(cutoff.getDate() - 6); // today + previous 6 days = 7 days
  return date >= cutoff && dateStr <= getLocalDateKey(today);
}

function extractRecordsFromEntries(entries) {
  // Sort ascending so ties keep the earlier original PR date
  const ordered = [...entries].sort((a, b) =>
    String(a.date).localeCompare(String(b.date))
  );

  let heaviest = null;
  let bestVolume = null;
  let bestE1rm = null;
  let maxReps = null;

  for (const entry of ordered) {
    const w = round2(entry.topWeight ?? 0);
    const wr = Number(entry.topWeightReps ?? 0);
    const vol = round2(entry.volume ?? 0);
    const reps = Number(entry.maxReps ?? 0);

    if (
      !heaviest ||
      w > heaviest.weight ||
      (w === heaviest.weight && wr > heaviest.reps)
    ) {
      heaviest = { weight: w, reps, date: entry.date };
    }

    if (!bestVolume || vol > bestVolume.volume) {
      bestVolume = { volume: vol, date: entry.date };
    }

    if (typeof entry.e1rm === "number" && Number.isFinite(entry.e1rm)) {
      const e = round2(entry.e1rm);
      if (!bestE1rm || e > bestE1rm.e1rm) {
        bestE1rm = {
          e1rm: e,
          sourceWeight:
            typeof entry.e1rmWeight === "number" ? round2(entry.e1rmWeight) : w,
          sourceReps:
            typeof entry.e1rmReps === "number" ? entry.e1rmReps : wr,
          date: entry.date,
        };
      }
    }

    if (!maxReps || reps > maxReps.reps) {
      maxReps = { reps, date: entry.date };
    }
  }

  return { heaviest, bestVolume, bestE1rm, maxReps };
}

/**
 * Derive personal records per exercise directly from exerciseLog.
 * Sorted by most recent PR date descending.
 */
export function computePersonalRecords(
  exerciseLog = [],
  exercises = {},
  today = new Date()
) {
  const byId = new Map();

  for (const entry of exerciseLog) {
    if (!entry || !entry.exerciseId || !entry.date) continue;
    const list = byId.get(entry.exerciseId) ?? [];
    list.push(entry);
    byId.set(entry.exerciseId, list);
  }

  const results = [];

  for (const [exerciseId, entries] of byId.entries()) {
    const isBodyweight = entries.every((e) => Number(e.topWeight) === 0);
    const recs = extractRecordsFromEntries(entries);
    const latestEntry = [...entries].sort((a, b) =>
      String(b.date).localeCompare(String(a.date))
    )[0];

    const liveName = exercises?.[exerciseId]?.name ?? latestEntry?.name ?? "Exercise";
    const isRemoved = !exercises?.[exerciseId];

    const prDates = isBodyweight
      ? [recs.maxReps?.date].filter(Boolean)
      : [recs.heaviest?.date, recs.bestVolume?.date, recs.bestE1rm?.date].filter(
          Boolean
        );
    const mostRecentPrDate =
      prDates.sort((a, b) => String(b).localeCompare(String(a)))[0] ?? "";

    results.push({
      exerciseId,
      name: liveName,
      isRemoved,
      isBodyweight,
      mostRecentPrDate,
      hasNewPr: isWithinLast7Days(mostRecentPrDate, today),
      heaviest: recs.heaviest
        ? { ...recs.heaviest, isNew: isWithinLast7Days(recs.heaviest.date, today) }
        : null,
      bestVolume: recs.bestVolume
        ? {
            ...recs.bestVolume,
            isNew: isWithinLast7Days(recs.bestVolume.date, today),
          }
        : null,
      bestE1rm: recs.bestE1rm
        ? { ...recs.bestE1rm, isNew: isWithinLast7Days(recs.bestE1rm.date, today) }
        : null,
      maxReps: recs.maxReps
        ? { ...recs.maxReps, isNew: isWithinLast7Days(recs.maxReps.date, today) }
        : null,
    });
  }

  return results.sort((a, b) => {
    const dateDiff = String(b.mostRecentPrDate).localeCompare(
      String(a.mostRecentPrDate)
    );
    if (dateDiff !== 0) return dateDiff;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Compare a newly finished session's exercise entries against earlier
 * exerciseLog entries (excluding this session). First-ever session of an
 * exercise has no baseline and triggers NO PRs.
 */
export function detectSessionPRs(
  previousExerciseLog = [],
  newExerciseEntries = [],
  sessionId
) {
  const prs = [];

  for (const entry of newExerciseEntries ?? []) {
    if (!entry || !entry.exerciseId) continue;

    const earlierEntries = (previousExerciseLog ?? []).filter(
      (e) => e.exerciseId === entry.exerciseId && e.sessionId !== sessionId
    );
    // First-ever session has no baseline -> no PRs
    if (earlierEntries.length === 0) continue;

    const base = extractRecordsFromEntries(earlierEntries);
    const isBodyweight = [...earlierEntries, entry].every(
      (e) => Number(e.topWeight) === 0
    );

    if (isBodyweight) {
      const nextReps = Number(entry.maxReps ?? 0);
      if (base.maxReps && nextReps > base.maxReps.reps) {
        prs.push({
          exerciseId: entry.exerciseId,
          name: entry.name,
          kind: "maxReps",
          label: "max reps",
          current: `${nextReps} reps`,
          previous: `${base.maxReps.reps} reps`,
        });
      }
      continue;
    }

    const w = round2(entry.topWeight ?? 0);
    const wr = Number(entry.topWeightReps ?? 0);
    if (
      base.heaviest &&
      (w > base.heaviest.weight ||
        (w === base.heaviest.weight && wr > base.heaviest.reps))
    ) {
      prs.push({
        exerciseId: entry.exerciseId,
        name: entry.name,
        kind: "heaviest",
        label: "heaviest set",
        current: `${w} × ${wr}`,
        previous: `${base.heaviest.weight} × ${base.heaviest.reps}`,
      });
    }

    const vol = round2(entry.volume ?? 0);
    if (base.bestVolume && vol > base.bestVolume.volume) {
      prs.push({
        exerciseId: entry.exerciseId,
        name: entry.name,
        kind: "volume",
        label: "best volume",
        current: `${Math.round(vol)} kg`,
        previous: `${Math.round(base.bestVolume.volume)} kg`,
      });
    }

    if (typeof entry.e1rm === "number" && Number.isFinite(entry.e1rm)) {
      const nextE1rm = round2(entry.e1rm);
      if (base.bestE1rm && nextE1rm > base.bestE1rm.e1rm) {
        prs.push({
          exerciseId: entry.exerciseId,
          name: entry.name,
          kind: "e1rm",
          label: "best est. 1RM",
          current: `${nextE1rm.toFixed(1)} kg`,
          previous: `${base.bestE1rm.e1rm.toFixed(1)} kg`,
        });
      }
    }
  }

  return prs;
}
