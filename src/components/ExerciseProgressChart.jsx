import { memo, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatE1RM,
  formatVolume,
  isBodyweightExercise,
  mergeExerciseLogByDate,
  round2,
} from "../data/logs.js";
import { formatDate, getLocalDateKey, parseLocalDateKey } from "../utils/date.js";
import { formatWeight } from "../utils/number.js";
import { Icon } from "./Icons.jsx";
import { ModalSheet } from "./ModalSheet.jsx";

const RANGES = [
  { id: "1M", label: "1M", months: 1 },
  { id: "3M", label: "3M", months: 3 },
  { id: "6M", label: "6M", months: 6 },
  { id: "All", label: "All", months: null },
];

const METRICS = [
  { id: "topWeight", label: "Top weight" },
  { id: "e1rm", label: "Est. 1RM" },
  { id: "volume", label: "Volume" },
];

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getRangeCutoff(rangeId) {
  const def = RANGES.find((r) => r.id === rangeId);
  if (!def || def.months === null) return null;
  const now = new Date();
  const cutoff = new Date(
    now.getFullYear(),
    now.getMonth() - def.months,
    now.getDate()
  );
  return getLocalDateKey(cutoff);
}

function getMetricValue(point, metric) {
  if (!point) return null;
  if (metric === "maxReps") return Number(point.maxReps ?? 0);
  if (metric === "topWeight") return Number(point.topWeight ?? 0);
  if (metric === "volume") return Number(point.volume ?? 0);
  if (metric === "e1rm") {
    return typeof point.e1rm === "number" && Number.isFinite(point.e1rm)
      ? point.e1rm
      : null;
  }
  return null;
}

function formatMetricValue(value, metric) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  if (metric === "maxReps") {
    const r = Math.round(value);
    return `${r} ${r === 1 ? "rep" : "reps"}`;
  }
  if (metric === "e1rm") return `${formatE1RM(value)} kg`;
  if (metric === "volume")
    return `${Number(Math.round(value)).toLocaleString("en-IN")} kg`;
  return `${formatWeight(value)} kg`;
}

function formatAxisTick(value, metric) {
  if (!Number.isFinite(value)) return "";
  if (metric === "maxReps") return `${Math.round(value)}`;
  if (metric === "volume") {
    if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`;
    return `${Math.round(value)}`;
  }
  if (metric === "e1rm") return value.toFixed(1);
  return formatWeight(round2(value));
}

function formatTimestampShort(ts) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatDelta(latest, first, metric) {
  if (
    typeof latest !== "number" ||
    typeof first !== "number" ||
    !Number.isFinite(latest) ||
    !Number.isFinite(first)
  ) {
    return { text: "—", tone: "flat" };
  }

  const diff = round2(latest - first);
  const sign = diff > 0 ? "+" : "";
  const tone = diff > 0 ? "up" : diff < 0 ? "down" : "flat";

  let absText;
  if (metric === "maxReps") {
    const r = Math.round(diff);
    absText = `${sign}${r} ${Math.abs(r) === 1 ? "rep" : "reps"}`;
  } else if (metric === "e1rm") {
    absText = `${sign}${diff.toFixed(1)} kg`;
  } else if (metric === "volume") {
    absText = `${sign}${Math.round(diff).toLocaleString("en-IN")} kg`;
  } else {
    absText = `${sign}${formatWeight(diff)} kg`;
  }

  if (first > 0) {
    const pct = Math.round(((latest - first) / first) * 100);
    const pctSign = pct > 0 ? "+" : "";
    return { text: `${absText}, ${pctSign}${pct}%`, tone };
  }

  return { text: absText, tone };
}

function ProgressTooltip({ active, payload, isBodyweight }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="progress-tooltip" role="status">
      <div className="progress-tooltip-head">
        <strong>{formatDate(point.date)}</strong>
        {point.isPR && <span className="progress-pr-badge">PR</span>}
      </div>
      <div className="progress-tooltip-grid">
        <span>
          Top set:{" "}
          <strong>
            {isBodyweight
              ? `${point.maxReps} reps`
              : `${formatWeight(point.topWeight)} kg × ${point.topWeightReps}`}
          </strong>
        </span>
        {!isBodyweight && (
          <>
            <span>
              Volume: <strong>{formatVolume(point.volume)} kg</strong>
            </span>
            <span>
              Est. 1RM:{" "}
              <strong>
                {point.e1rm !== null ? `${formatE1RM(point.e1rm)} kg` : "—"}
              </strong>
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function renderCustomDot(props) {
  const { cx, cy, payload } = props;
  if (typeof cx !== "number" || typeof cy !== "number") return null;
  const isPR = Boolean(payload?.isPR);

  return (
    <g key={payload?.date}>
      {isPR && (
        <circle
          cx={cx}
          cy={cy}
          r={8}
          fill="var(--accent-soft, rgba(250, 204, 21, 0.18))"
          stroke="var(--accent, #FACC15)"
          strokeWidth={1.6}
        />
      )}
      <circle
        cx={cx}
        cy={cy}
        r={4.2}
        fill={isPR ? "var(--accent, #FACC15)" : "var(--bg, #111214)"}
        stroke={isPR ? "var(--accent-text, #141416)" : "var(--accent, #FACC15)"}
        strokeWidth={2}
      />
    </g>
  );
}

export const ExerciseProgressChart = memo(function ExerciseProgressChart({
  exerciseLog = [],
  exercises = {},
  rememberedExerciseId = null,
  onRememberExercise,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [metric, setMetric] = useState("topWeight");
  const [range, setRange] = useState("3M");

  const loggedExercises = useMemo(() => {
    const byId = new Map();

    for (const entry of exerciseLog) {
      if (!entry || !entry.exerciseId || !entry.date) continue;
      const existing = byId.get(entry.exerciseId);
      const isRemoved = !exercises?.[entry.exerciseId];
      const liveName = exercises?.[entry.exerciseId]?.name ?? entry.name ?? "Exercise";

      if (!existing) {
        byId.set(entry.exerciseId, {
          exerciseId: entry.exerciseId,
          name: liveName,
          lastDate: entry.date,
          isRemoved,
          sessionsCount: 1,
        });
      } else {
        existing.sessionsCount += 1;
        if (entry.date >= existing.lastDate) {
          existing.lastDate = entry.date;
          existing.name = liveName;
        }
        existing.isRemoved = isRemoved;
      }
    }

    return Array.from(byId.values()).sort((a, b) => {
      const dateDiff = String(b.lastDate).localeCompare(String(a.lastDate));
      if (dateDiff !== 0) return dateDiff;
      return a.name.localeCompare(b.name);
    });
  }, [exerciseLog, exercises]);

  const selectedExercise = useMemo(() => {
    if (loggedExercises.length === 0) return null;
    if (rememberedExerciseId) {
      const match = loggedExercises.find(
        (ex) => ex.exerciseId === rememberedExerciseId
      );
      if (match) return match;
    }
    return loggedExercises[0];
  }, [loggedExercises, rememberedExerciseId]);

  const selectedExerciseId = selectedExercise?.exerciseId ?? null;
  const isBodyweight = useMemo(
    () =>
      selectedExerciseId
        ? isBodyweightExercise(exerciseLog, selectedExerciseId)
        : false,
    [exerciseLog, selectedExerciseId]
  );

  const effectiveMetric = isBodyweight ? "maxReps" : metric;

  const allTimePoints = useMemo(() => {
    if (!selectedExerciseId) return [];
    const matching = exerciseLog.filter(
      (entry) => entry.exerciseId === selectedExerciseId
    );
    return mergeExerciseLogByDate(matching);
  }, [exerciseLog, selectedExerciseId]);

  const prDateSet = useMemo(() => {
    const set = new Set();
    let bestSoFar = -Infinity;
    let seenAny = false;

    for (const point of allTimePoints) {
      const value = getMetricValue(point, effectiveMetric);
      if (value === null) continue;
      if (!seenAny) {
        seenAny = true;
        bestSoFar = value;
      } else if (value > bestSoFar) {
        bestSoFar = value;
        set.add(point.date);
      }
    }
    return set;
  }, [allTimePoints, effectiveMetric]);

  const chartPoints = useMemo(() => {
    const cutoff = getRangeCutoff(range);
    return allTimePoints
      .filter((p) => !cutoff || p.date >= cutoff)
      .map((p) => ({
        ...p,
        ts: parseLocalDateKey(p.date)?.getTime() ?? 0,
        value: getMetricValue(p, effectiveMetric),
        isPR: prDateSet.has(p.date),
      }))
      .filter((p) => p.value !== null);
  }, [allTimePoints, range, effectiveMetric, prDateSet]);

  const latestPoint =
    chartPoints.length > 0 ? chartPoints[chartPoints.length - 1] : null;
  const firstPoint = chartPoints.length > 0 ? chartPoints[0] : null;
  const bestInRange = useMemo(() => {
    if (chartPoints.length === 0) return null;
    return chartPoints.reduce(
      (max, p) => (p.value > max ? p.value : max),
      -Infinity
    );
  }, [chartPoints]);

  const delta = useMemo(
    () =>
      latestPoint && firstPoint
        ? formatDelta(latestPoint.value, firstPoint.value, effectiveMetric)
        : { text: "—", tone: "flat" },
    [latestPoint, firstPoint, effectiveMetric]
  );

  const yDomain = useMemo(() => {
    if (chartPoints.length === 0) return ["auto", "auto"];
    const values = chartPoints.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    if (span === 0) {
      const pad = Math.max(1, Math.abs(max) * 0.08);
      return [Math.max(0, min - pad), max + pad];
    }
    const pad = span * 0.18;
    return [min >= 0 ? Math.max(0, min - pad) : min - pad, max + pad];
  }, [chartPoints]);

  const xDomain = useMemo(() => {
    if (chartPoints.length === 0) return ["auto", "auto"];
    if (chartPoints.length === 1) {
      const t = chartPoints[0].ts;
      const dayMs = 24 * 60 * 60 * 1000;
      return [t - dayMs, t + dayMs];
    }
    return ["dataMin", "dataMax"];
  }, [chartPoints]);

  const animKey = `${selectedExerciseId ?? "none"}-${effectiveMetric}-${range}`;
  const reducedMotion = prefersReducedMotion();

  function handleSelectExercise(exId) {
    onRememberExercise?.(exId);
    setPickerOpen(false);
  }

  return (
    <div className="progress-card stats-card">
      <div className="progress-head">
        <div>
          <p className="eyebrow">EXERCISE PROGRESS</p>
          <button
            type="button"
            className="progress-ex-trigger"
            onClick={() => loggedExercises.length > 0 && setPickerOpen(true)}
            disabled={loggedExercises.length === 0}
            aria-label="Choose exercise for progress chart"
          >
            <span className="progress-ex-name">
              {selectedExercise
                ? `${selectedExercise.name}${selectedExercise.isRemoved ? " (removed)" : ""}`
                : "No exercises yet"}
            </span>
            {loggedExercises.length > 0 && <Icon name="down" size={16} />}
          </button>
        </div>
      </div>

      {!selectedExercise ? (
        <div className="progress-empty">
          <p className="muted">Finish a workout to see your progress.</p>
        </div>
      ) : (
        <>
          <div className="progress-controls">
            {isBodyweight ? (
              <div
                className="progress-pill-track is-single"
                role="group"
                aria-label="Metric"
              >
                <span className="progress-pill active">Max reps</span>
              </div>
            ) : (
              <div
                className="progress-pill-track"
                role="group"
                aria-label="Metric"
              >
                {METRICS.map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    className={`progress-pill ${effectiveMetric === m.id ? "active" : ""}`}
                    onClick={() => setMetric(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            <div
              className="progress-range-row"
              role="group"
              aria-label="Time range"
            >
              {RANGES.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  className={`progress-range-btn ${range === r.id ? "active" : ""}`}
                  onClick={() => setRange(r.id)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="progress-stats-row">
            <div className="progress-stat">
              <span className="progress-stat-label">Latest</span>
              <strong className="progress-stat-value">
                {latestPoint
                  ? formatMetricValue(latestPoint.value, effectiveMetric)
                  : "—"}
              </strong>
            </div>
            <div className="progress-stat">
              <span className="progress-stat-label">Change</span>
              <strong className={`progress-stat-value is-${delta.tone}`}>
                {chartPoints.length >= 2 ? delta.text : "—"}
              </strong>
            </div>
            <div className="progress-stat">
              <span className="progress-stat-label">Best</span>
              <strong className="progress-stat-value">
                {bestInRange !== null
                  ? formatMetricValue(bestInRange, effectiveMetric)
                  : "—"}
              </strong>
            </div>
          </div>

          {chartPoints.length === 0 ? (
            <div className="progress-empty">
              <p className="muted">Finish a workout to see your progress.</p>
            </div>
          ) : (
            <div className="progress-chart-wrap">
              <ResponsiveContainer width="100%" height={190}>
                <LineChart
                  key={animKey}
                  data={chartPoints}
                  margin={{ top: 14, right: 14, left: -12, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 4"
                    vertical={false}
                    stroke="var(--chart-grid, rgba(167, 173, 183, 0.2))"
                  />
                  <XAxis
                    dataKey="ts"
                    type="number"
                    scale="time"
                    domain={xDomain}
                    tickFormatter={formatTimestampShort}
                    tick={{ fill: "var(--muted)", fontSize: 10 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--chart-grid, rgba(167, 173, 183, 0.24))" }}
                    tickCount={4}
                  />
                  <YAxis
                    domain={yDomain}
                    tickFormatter={(v) => formatAxisTick(v, effectiveMetric)}
                    tick={{ fill: "var(--muted)", fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    width={46}
                  />
                  <Tooltip
                    content={<ProgressTooltip isBodyweight={isBodyweight} />}
                    cursor={{ stroke: "var(--accent, #FACC15)", strokeOpacity: 0.4, strokeDasharray: "3 3" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="var(--accent, #FACC15)"
                    strokeWidth={2.5}
                    dot={renderCustomDot}
                    activeDot={{
                      r: 6,
                      fill: "var(--accent, #FACC15)",
                      stroke: "var(--bg, #111214)",
                      strokeWidth: 2,
                    }}
                    isAnimationActive={!reducedMotion}
                    animationDuration={600}
                    animationEasing="ease-out"
                  />
                </LineChart>
              </ResponsiveContainer>

              {chartPoints.length === 1 && (
                <p className="progress-single-note muted">
                  Log this exercise once more to draw a line.
                </p>
              )}
            </div>
          )}
        </>
      )}

      <ModalSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        labelledBy="progress-picker-title"
        centered={false}
      >
        <h2 id="progress-picker-title">Choose exercise</h2>
        <p className="muted">Most recently trained exercises appear first.</p>
        <div className="picker-list">
          {loggedExercises.map((ex) => {
            const isActive = ex.exerciseId === selectedExerciseId;
            return (
              <button
                type="button"
                key={ex.exerciseId}
                className={`picker-option ${isActive ? "active" : ""}`}
                onClick={() => handleSelectExercise(ex.exerciseId)}
              >
                <span className="progress-picker-info">
                  <strong>
                    {ex.name}
                    {ex.isRemoved && (
                      <span className="progress-removed-tag"> (removed)</span>
                    )}
                  </strong>
                  <span className="muted">
                    Last: {formatDate(ex.lastDate)} · {ex.sessionsCount}{" "}
                    {ex.sessionsCount === 1 ? "session" : "sessions"}
                  </span>
                </span>
                {isActive && <Icon name="check" size={16} />}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="secondary-button full-button"
          onClick={() => setPickerOpen(false)}
        >
          Close
        </button>
      </ModalSheet>
    </div>
  );
});
