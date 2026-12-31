import { memo } from "react";
import { ConsistencyCard } from "../components/ConsistencyCard.jsx";
import { ExerciseProgressChart } from "../components/ExerciseProgressChart.jsx";
import { PersonalRecordsList } from "../components/PersonalRecordsList.jsx";
import { WeeklyVolumeCard } from "../components/WeeklyVolumeCard.jsx";

export const StatsScreen = memo(function StatsScreen({
  sessionLog,
  exerciseLog,
  exercises,
  schedule,
  rememberedChartExerciseId,
  onRememberChartExercise,
}) {
  return (
    <section className="screen view-enter" key="stats-screen">
      <p className="eyebrow">TRAINING ANALYTICS</p>
      <h1>
        Stats<span className="brand-dot">.</span>
      </h1>
      <p className="muted">
        Long-term progress computed from your permanent workout summaries.
      </p>

      <div className="stats-stack">
        <ConsistencyCard
          sessionLog={sessionLog}
          schedule={schedule}
        />

        <ExerciseProgressChart
          exerciseLog={exerciseLog}
          exercises={exercises}
          rememberedExerciseId={rememberedChartExerciseId}
          onRememberExercise={onRememberChartExercise}
        />

        <WeeklyVolumeCard sessionLog={sessionLog} />

        <PersonalRecordsList
          exerciseLog={exerciseLog}
          exercises={exercises}
        />
      </div>
    </section>
  );
});
