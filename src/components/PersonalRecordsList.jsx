import { memo, useMemo, useState } from "react";
import {
  computePersonalRecords,
  formatE1RM,
  formatVolume,
} from "../data/logs.js";
import { formatDate } from "../utils/date.js";
import { formatWeight } from "../utils/number.js";
import { Icon } from "./Icons.jsx";

export const PersonalRecordsList = memo(function PersonalRecordsList({ exerciseLog = [], exercises = {} }) {
  const [expandedId, setExpandedId] = useState(null);

  const records = useMemo(
    () => computePersonalRecords(exerciseLog, exercises),
    [exerciseLog, exercises]
  );

  if (records.length === 0) {
    return null;
  }

  return (
    <div className="pr-section">
      <div className="pr-section-head">
        <p className="eyebrow">PERSONAL RECORDS</p>
        <span className="muted pr-count">
          {records.length} {records.length === 1 ? "exercise" : "exercises"}
        </span>
      </div>

      <div className="pr-list">
        {records.map((rec) => {
          const isExpanded = expandedId === rec.exerciseId;
          const headline = rec.isBodyweight
            ? `${rec.maxReps?.reps ?? 0} reps`
            : `${formatWeight(rec.heaviest?.weight ?? 0)} kg × ${rec.heaviest?.reps ?? 0}`;

          return (
            <article
              key={rec.exerciseId}
              className={`pr-card ${isExpanded ? "is-expanded" : ""}`}
            >
              <button
                type="button"
                className="pr-card-head"
                aria-expanded={isExpanded}
                onClick={() =>
                  setExpandedId(isExpanded ? null : rec.exerciseId)
                }
              >
                <div className="pr-card-title-wrap">
                  <div className="pr-title-line">
                    <strong>
                      {rec.name}
                      {rec.isRemoved && (
                        <span className="progress-removed-tag"> (removed)</span>
                      )}
                    </strong>
                    {rec.hasNewPr && <span className="pr-new-badge">NEW</span>}
                  </div>
                  <span className="muted pr-headline">
                    {rec.isBodyweight ? "Max reps: " : "Heaviest: "}
                    <span className="pr-headline-val">{headline}</span>
                  </span>
                </div>
                <span className={`pr-chevron ${isExpanded ? "is-open" : ""}`}>
                  <Icon name="down" size={16} />
                </span>
              </button>

              {isExpanded && (
                <div className="pr-card-body">
                  {rec.isBodyweight ? (
                    <div className="pr-row">
                      <div className="pr-row-label">
                        <span>Max reps</span>
                        {rec.maxReps?.isNew && (
                          <span className="pr-new-badge">NEW</span>
                        )}
                      </div>
                      <div className="pr-row-val">
                        <strong>{rec.maxReps?.reps ?? 0} reps</strong>
                        <span className="muted">
                          {formatDate(rec.maxReps?.date)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="pr-row">
                        <div className="pr-row-label">
                          <span>Heaviest set</span>
                          {rec.heaviest?.isNew && (
                            <span className="pr-new-badge">NEW</span>
                          )}
                        </div>
                        <div className="pr-row-val">
                          <strong>
                            {formatWeight(rec.heaviest?.weight ?? 0)} kg ×{" "}
                            {rec.heaviest?.reps ?? 0}
                          </strong>
                          <span className="muted">
                            {formatDate(rec.heaviest?.date)}
                          </span>
                        </div>
                      </div>

                      <div className="pr-row">
                        <div className="pr-row-label">
                          <span>Best volume</span>
                          {rec.bestVolume?.isNew && (
                            <span className="pr-new-badge">NEW</span>
                          )}
                        </div>
                        <div className="pr-row-val">
                          <strong>
                            {formatVolume(rec.bestVolume?.volume ?? 0)} kg
                          </strong>
                          <span className="muted">
                            {formatDate(rec.bestVolume?.date)}
                          </span>
                        </div>
                      </div>

                      <div className="pr-row">
                        <div className="pr-row-label">
                          <span>Best est. 1RM</span>
                          {rec.bestE1rm?.isNew && (
                            <span className="pr-new-badge">NEW</span>
                          )}
                        </div>
                        <div className="pr-row-val">
                          <strong>
                            {rec.bestE1rm
                              ? `${formatE1RM(rec.bestE1rm.e1rm)} kg`
                              : "—"}
                          </strong>
                          <span className="muted">
                            {rec.bestE1rm
                              ? `${formatWeight(rec.bestE1rm.sourceWeight)} kg × ${rec.bestE1rm.sourceReps} · ${formatDate(rec.bestE1rm.date)}`
                              : "1–12 reps required"}
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
});
