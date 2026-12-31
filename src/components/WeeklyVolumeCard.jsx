import { memo, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { computeWeeklyVolumeSeries, formatShortVolume } from "../data/stats.js";

const RANGE_OPTIONS = [
  { id: 8, label: "8W" },
  { id: 12, label: "12W" },
  { id: 26, label: "26W" },
];

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function VolumeTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="vol-tooltip">
      <strong>{point.rangeLabel}</strong>
      <div className="vol-tooltip-rows">
        <span>
          Volume: <strong>{Math.round(point.volume).toLocaleString("en-IN")} kg</strong>
        </span>
        <span>
          Workouts: <strong>{point.workouts}</strong>
        </span>
        <span>
          Sets: <strong>{point.sets}</strong>
        </span>
        {typeof point.avg4w === "number" && (
          <span>
            4-wk avg: <strong>{Math.round(point.avg4w).toLocaleString("en-IN")} kg</strong>
          </span>
        )}
      </div>
    </div>
  );
}

export const WeeklyVolumeCard = memo(function WeeklyVolumeCard({ sessionLog = [] }) {
  const [weeksCount, setWeeksCount] = useState(8);

  const stats = useMemo(
    () => computeWeeklyVolumeSeries(sessionLog, weeksCount),
    [sessionLog, weeksCount]
  );

  const hasAnyVolume = stats.series.some((w) => w.volume > 0);
  const reducedMotion = prefersReducedMotion();

  return (
    <div className="stats-card volume-card">
      <div className="stats-card-head">
        <div>
          <p className="eyebrow">WEEKLY VOLUME</p>
          <h2 className="stats-card-title">
            {stats.lastCompleted
              ? `${Math.round(stats.lastCompleted.volume).toLocaleString("en-IN")} kg`
              : "0 kg"}
          </h2>
          <p className="muted volume-sub">
            Last completed week
            {stats.wowPct !== null && (
              <span
                className={`volume-delta ${
                  stats.wowPct > 0 ? "is-up" : stats.wowPct < 0 ? "is-down" : ""
                }`}
              >
                {" "}
                ({stats.wowPct > 0 ? "+" : ""}
                {stats.wowPct}% vs prev)
              </span>
            )}
          </p>
        </div>

        <div className="volume-range-track" role="group" aria-label="Week range">
          {RANGE_OPTIONS.map((opt) => (
            <button
              type="button"
              key={opt.id}
              className={`volume-range-btn ${weeksCount === opt.id ? "active" : ""}`}
              onClick={() => setWeeksCount(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {stats.currentWeek && (
        <p className="volume-current-line muted">
          This week:{" "}
          <strong>
            {stats.currentVsLastPct !== null
              ? `${stats.currentVsLastPct}% of last week so far`
              : `${Math.round(stats.currentWeek.volume).toLocaleString("en-IN")} kg so far`}
          </strong>
        </p>
      )}

      {!hasAnyVolume ? (
        <div className="progress-empty">
          <p className="muted">Finish a weighted workout to see weekly volume.</p>
        </div>
      ) : (
        <div className="volume-chart-box">
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart
              data={stats.series}
              margin={{ top: 10, right: 8, left: -14, bottom: 2 }}
            >
              <defs>
                <pattern
                  id="currentWeekHatch"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="6"
                    stroke="var(--text)"
                    strokeWidth="2"
                    strokeOpacity="0.45"
                  />
                </pattern>
              </defs>
              <CartesianGrid
                strokeDasharray="3 4"
                vertical={false}
                stroke="var(--chart-grid, rgba(167, 173, 183, 0.2))"
              />
              <XAxis
                dataKey="label"
                tick={{ fill: "var(--muted)", fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: "var(--chart-grid, rgba(167, 173, 183, 0.24))" }}
                interval={weeksCount === 26 ? 4 : weeksCount === 12 ? 1 : 0}
              />
              <YAxis
                domain={[0, "auto"]}
                tickFormatter={formatShortVolume}
                tick={{ fill: "var(--muted)", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={46}
              />
              <Tooltip
                cursor={{ fill: "var(--accent-soft, rgba(250, 204, 21, 0.1))" }}
                content={<VolumeTooltip />}
              />
              <Bar
                dataKey="volume"
                radius={[6, 6, 2, 2]}
                maxBarSize={26}
                minPointSize={2}
                isAnimationActive={!reducedMotion}
                animationDuration={500}
              >
                {stats.series.map((entry) => (
                  <Cell
                    key={entry.weekKey}
                    fill={
                      entry.isCurrent
                        ? "url(#currentWeekHatch)"
                        : entry.volume > 0
                        ? "var(--accent, #FACC15)"
                        : "var(--chart-empty-bar, rgba(168, 168, 162, 0.16))"
                    }
                    stroke={
                      entry.isCurrent
                        ? "var(--accent, #FACC15)"
                        : entry.volume === 0
                        ? "var(--chart-grid, rgba(168, 168, 162, 0.3))"
                        : "none"
                    }
                    strokeWidth={entry.isCurrent ? 1.5 : entry.volume === 0 ? 1 : 0}
                    strokeDasharray={entry.isCurrent ? "3 2" : undefined}
                  />
                ))}
              </Bar>
              <Line
                type="monotone"
                dataKey="avg4w"
                stroke="var(--trend-line, #F5F5F4)"
                strokeWidth={2.2}
                dot={{ r: 2.5, fill: "var(--trend-line, #F5F5F4)", strokeWidth: 0 }}
                activeDot={{
                  r: 4.5,
                  fill: "var(--accent, #FACC15)",
                  stroke: "var(--bg, #111214)",
                  strokeWidth: 2,
                }}
                connectNulls={false}
                isAnimationActive={!reducedMotion}
                animationDuration={550}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      <p className="volume-note muted">
        Includes weighted sets only. Bodyweight exercises add 0 volume.
      </p>
    </div>
  );
});
