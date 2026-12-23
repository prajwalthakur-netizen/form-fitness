
import { getRecentDateCutoff } from "../utils/date";

export function cleanupExpiredSessions(data, today = new Date()) {
  const cutoff = getRecentDateCutoff(today);

  const sessions = data.sessions.filter((session) => {
    return (
      typeof session.date === "string" &&
      session.date >= cutoff
    );
  });

  if (sessions.length === data.sessions.length) {
    return data;
  }

  return {
    ...data,
    sessions,
  };
}

export function getLatestExercisePerformance(data, exerciseId) {
  const permanentRecord = data.lastPerformance?.[exerciseId];

  if (permanentRecord) {
    return permanentRecord;
  }

  // Fallback for sessions imported from an older backup.
  const sessions = [...(data.sessions ?? [])].sort((a, b) =>
    String(b.date).localeCompare(String(a.date))
  );

  for (const session of sessions) {
    const performance = session.exerciseLogs?.[exerciseId];

    if (performance) {
      return {
        ...performance,
        date: performance.date ?? session.date,
        workoutName: performance.workoutName ?? session.workoutName,
      };
    }
  }

  return null;
}
