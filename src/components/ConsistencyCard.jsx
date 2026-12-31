import { memo, useMemo, useState } from "react";
import { computeConsistencyStats } from "../data/stats.js";
import { formatDate } from "../utils/date.js";

const ROW_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];

export const ConsistencyCard = memo(function ConsistencyCard({ sessionLog = [], schedule = [] }) {
  const [selectedDate, setSelectedDate] = useState(null);

  const stats = useMemo(
    () => computeConsistencyStats(sessionLog, schedule),
    [sessionLog, schedule]
  );

  const selectedCell = useMemo(() => {
    if (!selectedDate) return null;
    for (const week of stats.weeks) {
      const found = week.days.find((d) => d.date === selectedDate);
      if (found) return found;
    }
    return null;
  }, [selectedDate, stats.weeks]);

  return (
    <div className="stats-card consistency-card">
      <div className="stats-card-head">
        <div>
          <p className="eyebrow">CONSISTENCY</p>
          <h2 className="stats-card-title">Last 12 weeks</h2>
        </div>
        <div className="consistency-week-pill">
          <span className="muted">This week</span>
          <strong>
            {stats.weeklyGoal > 0
              ? `${stats.thisWeekCount} / ${stats.weeklyGoal}`
              : `${stats.thisWeekCount}`}
          </strong>
        </div>
      </div>

      <div className="consistency-metrics">
        <div className="consistency-metric">
          <span className="progress-stat-label">Streak</span>
          <strong>
            {stats.currentStreak} {stats.currentStreak === 1 ? "wk" : "wks"}
          </strong>
        </div>
        <div className="consistency-metric">
          <span className="progress-stat-label">Best</span>
          <strong>
            {stats.bestStreak} {stats.bestStreak === 1 ? "wk" : "wks"}
          </strong>
        </div>
        <div className="consistency-metric">
          <span className="progress-stat-label">Avg / wk</span>
          <strong>{stats.avgPerWeek}</strong>
        </div>
      </div>

      <div className="consistency-grid-scroll">
        <div className="consistency-month-row">
          <span className="consistency-day-spacer" aria-hidden="true" />
          {stats.weeks.map((week) => (
            <span key={week.weekKey} className="consistency-month-label">
              {week.monthLabel}
            </span>
          ))}
        </div>

        <div className="consistency-grid-body">
          <div className="consistency-day-labels" aria-hidden="true">
            {ROW_LABELS.map((label, idx) => (
              <span key={idx} className="consistency-day-label">
                {label}
              </span>
            ))}
          </div>

          <div
            className="consistency-heatmap"
            role="grid"
            aria-label="12-week workout consistency grid"
          >
            {stats.weeks.map((week) =>
              week.days.map((cell) => {
                const isSelected = selectedDate === cell.date;
                const cls = [
                  "consistency-cell",
                  cell.trained ? "is-trained" : "is-empty",
                  cell.isToday ? "is-today" : "",
                  cell.isFuture ? "is-future" : "",
                  isSelected ? "is-selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <button
                    type="button"
                    key={cell.date}
                    className={cls}
                    style={{ gridRow: cell.dayOfWeek + 1 }}
                    aria-label={`${formatDate(cell.date)}${cell.trained ? ", trained" : ""}`}
                    onClick={() =>
                      setSelectedDate(isSelected ? null : cell.date)
                    }
                  />
                );
              })
            )}
          </div>
        </div>
      </div>

      {selectedCell && (
        <div className="consistency-tooltip" role="status">
          <div className="consistency-tooltip-head">
            <strong>{formatDate(selectedCell.date)}</strong>
            {selectedCell.trained && (
              <span className="consistency-vol">
                {Math.round(selectedCell.info.volume).toLocaleString("en-IN")} kg
              </span>
            )}
          </div>
          {selectedCell.trained ? (
            <p className="muted">
              {selectedCell.info.workouts.join(", ")} ·{" "}
              {selectedCell.info.setsDone}{" "}
              {selectedCell.info.setsDone === 1 ? "set" : "sets"}
            </p>
          ) : (
            <p className="muted">
              {selectedCell.isFuture ? "Upcoming day." : "No workout logged."}
            </p>
          )}
        </div>
      )}
    </div>
  );
});
