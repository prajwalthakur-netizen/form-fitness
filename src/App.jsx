import { useEffect, useState } from "react";
import { Icon } from "./components/Icons.jsx";
import { createStarterSplitData } from "./data/defaults.js";
import { getLatestExercisePerformance, cleanupExpiredSessions } from "./data/history.js";
import { HistoryScreen } from "./screens/HistoryScreen.jsx";
import { LiveWorkoutScreen } from "./screens/LiveWorkoutScreen.jsx";
import { PlanScreen } from "./screens/PlanScreen.jsx";
import { SettingsScreen } from "./screens/SettingsScreen.jsx";
import { TodayScreen } from "./screens/TodayScreen.jsx";
import { useFitness } from "./state/StoreContext.jsx";
import { useBackHandler } from "./utils/backHandler.js";
import { getLocalDateKey, getWeekdayIndex } from "./utils/date.js";
import { formatWeight } from "./utils/number.js";

function buildActiveSession(data, workoutId) {
  const workout = data.workouts[workoutId];
  if (!workout) return null;

  const now = new Date();
  const dateKey = getLocalDateKey(now);

  const exercises = workout.exerciseIds
    .map((id) => data.exercises[id])
    .filter(Boolean)
    .map((exercise) => {
      const previous = getLatestExercisePerformance(data, exercise.id);
      const prevSets = previous?.sets ?? [];
      const count = Math.max(
        1,
        workout.exerciseSets?.[exercise.id] ?? exercise.plannedSets ?? 3
      );

      const sets = Array.from({ length: count }, (_, idx) => {
        const source =
          prevSets[idx] ??
          (prevSets.length > 0 ? prevSets[prevSets.length - 1] : null);

        return {
          id: `set-${exercise.id}-${idx + 1}`,
          weight: source ? formatWeight(source.weight) : "",
          reps: source ? String(source.reps) : "",
          saved: false,
          skipped: false,
          savedWeight: null,
          savedReps: null,
          editing: false,
        };
      });

      return {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        plannedSets: count,
        unit: exercise.unit ?? previous?.unit ?? "kg",
        skipped: false,
        note: "",
        sets,
      };
    });

  return {
    id: `session-${now.getTime()}`,
    date: dateKey,
    startedAt: now.toISOString(),
    workoutId: workout.id,
    workoutName: workout.name || "Workout",
    currentExerciseIndex: 0,
    exercises,
  };
}

function buildActiveSessionFromFinished(data, session) {
  const workout = data.workouts[session.workoutId];
  const logMap = session.exerciseLogs ?? {};

  // Keep original exercise order from workout, plus any logged exercises removed from plan
  const orderedIds = [
    ...(workout?.exerciseIds ?? []),
    ...Object.keys(logMap).filter(
      (id) => !(workout?.exerciseIds ?? []).includes(id)
    ),
  ];

  const exercises = orderedIds
    .map((id) => {
      const log = logMap[id];
      const ex = data.exercises[id];
      if (!log && !ex) return null;

      const plannedCount = Math.max(
        1,
        workout?.exerciseSets?.[id] ?? ex?.plannedSets ?? 3
      );
      const savedSets = log?.sets ?? [];
      const totalSets = Math.max(plannedCount, savedSets.length);

      const sets = Array.from({ length: totalSets }, (_, idx) => {
        const s = savedSets[idx];
        return {
          id: `set-${id}-${idx + 1}`,
          weight: s ? formatWeight(s.weight) : "",
          reps: s ? String(s.reps) : "",
          saved: Boolean(s),
          skipped: false,
          savedWeight: s ? s.weight : null,
          savedReps: s ? s.reps : null,
          editing: false,
        };
      });

      return {
        exerciseId: id,
        exerciseName: log?.name ?? ex?.name ?? "Exercise",
        plannedSets: log?.plannedSets ?? plannedCount,
        unit: log?.unit ?? ex?.unit ?? "kg",
        skipped: Boolean(log?.skipped),
        note: log?.note ?? "",
        sets,
      };
    })
    .filter(Boolean);

  return {
    id: session.id,
    editingSessionId: session.id,
    date: session.date,
    startedAt: session.startedAt ?? new Date().toISOString(),
    workoutId: session.workoutId,
    workoutName: session.workoutName || workout?.name || "Workout",
    currentExerciseIndex: 0,
    exercises,
  };
}

function getDateFromKey(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function App() {
  const { data, updateData, replaceData } = useFitness();
  const [activeTab, setActiveTab] = useState("Today");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inLiveWorkout, setInLiveWorkout] = useState(false);
  const [todayKey, setTodayKey] = useState(() => getLocalDateKey());
  const [overrideState, setOverrideState] = useState({
    date: getLocalDateKey(),
    workoutId: undefined,
  });
  const [headerHidden, setHeaderHidden] = useState(false);

  const todayIndex = getWeekdayIndex(getDateFromKey(todayKey));
  const lightTheme = data.settings.theme === "light";

  // Automatically roll over at local midnight and when app returns to foreground
  useEffect(() => {
    let midnightTimer;

    function syncCurrentDate() {
      const nowKey = getLocalDateKey();
      setTodayKey((prev) => {
        if (prev !== nowKey) {
          updateData((current) => cleanupExpiredSessions(current));
          return nowKey;
        }
        return prev;
      });
    }

    function scheduleNextMidnight() {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1
      );
      const ms = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = window.setTimeout(() => {
        syncCurrentDate();
        scheduleNextMidnight();
      }, ms);
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        syncCurrentDate();
      }
    }

    scheduleNextMidnight();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", syncCurrentDate);

    return () => {
      window.clearTimeout(midnightTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", syncCurrentDate);
    };
  }, [updateData]);

  // Reset today's override automatically if the date rolls over
  const overrideWorkoutId =
    overrideState.date === todayKey ? overrideState.workoutId : undefined;

  useEffect(() => {
    document.documentElement.classList.toggle("light-theme", lightTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", lightTheme ? "#f6f8fb" : "#0a0a0c");
    }
    if (typeof window !== "undefined" && window.FormNative?.setTheme) {
      window.FormNative.setTheme(lightTheme);
    }
  }, [lightTheme]);

  // Root-level Android back button navigation (LIFO stack handles sheets/sub-views first)
  useBackHandler(inLiveWorkout && Boolean(data.activeSession), () => {
    setInLiveWorkout(false);
    setActiveTab("Today");
    return true;
  });

  useBackHandler(settingsOpen && !inLiveWorkout, () => {
    setSettingsOpen(false);
    return true;
  });

  useBackHandler(!settingsOpen && !inLiveWorkout && activeTab !== "Today", () => {
    setActiveTab("Today");
    return true;
  });

  function toggleTheme() {
    updateData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        theme: current.settings.theme === "light" ? "dark" : "light",
      },
    }));
  }

  function handleSelectOverride(workoutId) {
    setOverrideState({
      date: todayKey,
      workoutId,
    });
  }

  function handleStartWorkout(workoutId) {
    const session = buildActiveSession(data, workoutId);
    if (!session || session.exercises.length === 0) return;

    updateData((current) => ({
      ...current,
      activeSession: session,
    }));
    setSettingsOpen(false);
    setInLiveWorkout(true);
  }

  function handleResumeWorkout() {
    if (!data.activeSession) return;
    setSettingsOpen(false);
    setInLiveWorkout(true);
  }

  function handleEditFinishedSession(session) {
    if (!session || session.status === "skipped") return;
    const draft = buildActiveSessionFromFinished(data, session);
    if (!draft || draft.exercises.length === 0) return;

    updateData((current) => ({
      ...current,
      activeSession: draft,
    }));
    setSettingsOpen(false);
    setInLiveWorkout(true);
  }

  function handleUpdateActiveSession(updater) {
    updateData((current) => {
      if (!current.activeSession) return current;
      const nextSession =
        typeof updater === "function"
          ? updater(current.activeSession)
          : updater;
      return {
        ...current,
        activeSession: nextSession,
      };
    });
  }

  function handleChangeExerciseUnit(exerciseId, unit) {
    updateData((current) => {
      const ex = current.exercises[exerciseId];
      if (!ex) return current;
      return {
        ...current,
        exercises: {
          ...current.exercises,
          [exerciseId]: { ...ex, unit },
        },
      };
    });
  }

  function handleDiscardActive() {
    updateData((current) => ({
      ...current,
      activeSession: null,
    }));
    setInLiveWorkout(false);
  }

  function handleFinishWorkout() {
    updateData((current) => {
      const draft = current.activeSession;
      if (!draft) return current;

      const exerciseLogs = {};
      const nextLastPerformance = { ...current.lastPerformance };

      for (const ex of draft.exercises) {
        const savedSets = ex.sets
          .filter(
            (s) =>
              s.saved &&
              typeof s.savedWeight === "number" &&
              typeof s.savedReps === "number"
          )
          .map((s) => ({
            weight: s.savedWeight,
            reps: s.savedReps,
          }));

        const skippedSets = ex.sets.filter((s) => s.skipped && !s.saved).length;
        const plannedSets = ex.plannedSets ?? ex.sets.length;
        const addedSets = Math.max(0, ex.sets.length - plannedSets);
        const isExerciseSkipped = Boolean(ex.skipped);

        if (savedSets.length === 0 && !isExerciseSkipped && skippedSets === 0) {
          continue;
        }

        const record = {
          exerciseId: ex.exerciseId,
          name: ex.exerciseName,
          date: draft.date,
          workoutName: draft.workoutName,
          unit: ex.unit === "plates" ? "plates" : "kg",
          note: (ex.note ?? "").trim(),
          plannedSets,
          addedSets,
          skippedSets,
          skipped: isExerciseSkipped,
          sets: savedSets,
        };

        exerciseLogs[ex.exerciseId] = record;

        // Only update permanent lastPerformance when at least one set was actually saved
        if (savedSets.length > 0) {
          const existingPerf = nextLastPerformance[ex.exerciseId];
          if (!existingPerf || record.date >= (existingPerf.date ?? "")) {
            nextLastPerformance[ex.exerciseId] = {
              exerciseId: record.exerciseId,
              name: record.name,
              date: record.date,
              workoutName: record.workoutName,
              unit: record.unit,
              note: record.note,
              sets: savedSets,
            };
          }
        }
      }

      const hasLoggedAny = Object.keys(exerciseLogs).length > 0;
      if (!hasLoggedAny) {
        return {
          ...current,
          activeSession: null,
        };
      }

      const isEditingExisting = Boolean(draft.editingSessionId);

      if (isEditingExisting) {
        const updatedSession = {
          id: draft.editingSessionId,
          date: draft.date,
          startedAt: draft.startedAt,
          finishedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          workoutId: draft.workoutId,
          workoutName: draft.workoutName,
          exerciseLogs,
        };

        const nextSessions = (current.sessions ?? []).map((s) =>
          s.id === draft.editingSessionId ? updatedSession : s
        );

        return cleanupExpiredSessions({
          ...current,
          sessions: nextSessions,
          lastPerformance: nextLastPerformance,
          activeSession: null,
        });
      }

      const completedSession = {
        id: draft.id,
        date: draft.date,
        startedAt: draft.startedAt,
        finishedAt: new Date().toISOString(),
        workoutId: draft.workoutId,
        workoutName: draft.workoutName,
        exerciseLogs,
      };

      return cleanupExpiredSessions({
        ...current,
        sessions: [completedSession, ...(current.sessions ?? [])],
        lastPerformance: nextLastPerformance,
        activeSession: null,
      });
    });

    setInLiveWorkout(false);
    setActiveTab("Today");
  }

  function handleSkipTodayWorkout(workout) {
    if (!workout) return;
    const now = new Date();
    const dateKey = getLocalDateKey(now);

    updateData((current) => {
      const alreadySkipped = (current.sessions ?? []).some(
        (s) => s.date === dateKey && s.status === "skipped" && s.workoutId === workout.id
      );
      if (alreadySkipped) return current;

      const skippedSession = {
        id: `session-${now.getTime()}`,
        date: dateKey,
        startedAt: now.toISOString(),
        finishedAt: now.toISOString(),
        workoutId: workout.id,
        workoutName: workout.name || "Workout",
        status: "skipped",
        exerciseLogs: {},
      };

      const shouldClearDraft =
        current.activeSession && current.activeSession.date === dateKey;

      return cleanupExpiredSessions({
        ...current,
        sessions: [skippedSession, ...(current.sessions ?? [])],
        activeSession: shouldClearDraft ? null : current.activeSession,
      });
    });
    setInLiveWorkout(false);
  }

  function handleUndoSkipToday(skippedSessionId) {
    updateData((current) => ({
      ...current,
      sessions: (current.sessions ?? []).filter((s) => s.id !== skippedSessionId),
    }));
  }

  function handleDeleteSession(sessionId) {
    updateData((current) => ({
      ...current,
      sessions: (current.sessions ?? []).filter((s) => s.id !== sessionId),
    }));
  }

  function handleLoadStarterSplit() {
    updateData((current) => {
      const starter = createStarterSplitData();
      return {
        ...current,
        exercises: { ...current.exercises, ...starter.exercises },
        workouts: { ...current.workouts, ...starter.workouts },
        schedule: starter.schedule,
      };
    });
  }

  function handleMarkBackedUp() {
    updateData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        lastBackupAt: new Date().toISOString(),
      },
    }));
  }

  const showLive = inLiveWorkout && data.activeSession;
  const showTopbar = !showLive && !settingsOpen && activeTab === "Today";

  // Auto-hide top header on scroll down, reveal on scroll up
  useEffect(() => {
    if (!showTopbar) return undefined;

    let lastY = window.scrollY;
    let ticking = false;

    function updateHeader() {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - lastY;

      if (currentY <= 24) {
        setHeaderHidden(false);
        lastY = currentY;
      } else if (delta > 8 && currentY > 72) {
        setHeaderHidden(true);
        lastY = currentY;
      } else if (delta < -6) {
        setHeaderHidden(false);
        lastY = currentY;
      }

      ticking = false;
    }

    function onScroll() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateHeader);
      }
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [showTopbar, activeTab]);

  return (
    <div className={lightTheme ? "app light-theme" : "app"}>
      {showTopbar && (
        <header className={`topbar ${headerHidden ? "is-hidden" : ""}`}>
          <div className="topbar-inner">
            <button
              type="button"
              className="brand"
              onClick={() => {
                setActiveTab("Today");
                setSettingsOpen(false);
                setInLiveWorkout(false);
                setHeaderHidden(false);
              }}
              aria-label="Go to Today"
            >
              <span className="brand-mark">
                <Icon name="dumbbell" size={23} />
              </span>
              <span>
                FORM<span className="brand-dot">.</span>
              </span>
            </button>

            <div className="topbar-actions">
              <button
                type="button"
                className="icon-button"
                onClick={() => {
                  setSettingsOpen(true);
                  setHeaderHidden(false);
                }}
                aria-label="Settings"
              >
                <Icon name="settings" size={20} />
              </button>
            </div>
          </div>
        </header>
      )}

      <main
        className={`main-content ${showLive ? "live-main" : ""} ${
          !showTopbar && !showLive ? "no-topbar" : ""
        }`}
        key={showLive ? "live" : settingsOpen ? "settings" : activeTab}
      >
        {showLive ? (
          <LiveWorkoutScreen
            data={data}
            activeSession={data.activeSession}
            onUpdateSession={handleUpdateActiveSession}
            onChangeExerciseUnit={handleChangeExerciseUnit}
            onFinishSession={handleFinishWorkout}
            onDiscardSession={handleDiscardActive}
            onExitToToday={() => {
              setInLiveWorkout(false);
              setActiveTab("Today");
            }}
          />
        ) : settingsOpen ? (
          <SettingsScreen
            data={data}
            lightTheme={lightTheme}
            setLightTheme={toggleTheme}
            onMarkBackedUp={handleMarkBackedUp}
            onReplaceData={replaceData}
            onBack={() => setSettingsOpen(false)}
          />
        ) : activeTab === "Today" ? (
          <TodayScreen
            data={data}
            todayKey={todayKey}
            todayIndex={todayIndex}
            overrideWorkoutId={overrideWorkoutId}
            onSelectOverride={handleSelectOverride}
            onStartWorkout={handleStartWorkout}
            onResumeWorkout={handleResumeWorkout}
            onEditSession={handleEditFinishedSession}
            onDiscardActive={handleDiscardActive}
            onSkipToday={handleSkipTodayWorkout}
            onUndoSkipToday={handleUndoSkipToday}
            onLoadStarter={handleLoadStarterSplit}
            onGoToHistory={() => setActiveTab("History")}
            onGoToPlan={() => setActiveTab("Plan")}
          />
        ) : activeTab === "History" ? (
          <HistoryScreen
            sessions={data.sessions}
            onEditSession={handleEditFinishedSession}
            onDeleteSession={handleDeleteSession}
          />
        ) : (
          <PlanScreen
            data={data}
            updateData={updateData}
            onLoadStarter={handleLoadStarterSplit}
          />
        )}
      </main>

      {!settingsOpen && !showLive && (
        <nav className="bottom-nav" aria-label="Main navigation">
          {[
            { label: "Today", icon: "today" },
            { label: "History", icon: "history" },
            { label: "Plan", icon: "plan" },
          ].map((item) => (
            <button
              type="button"
              key={item.label}
              className={`nav-item ${activeTab === item.label ? "active" : ""}`}
              onClick={() => {
                setActiveTab(item.label);
                setHeaderHidden(false);
              }}
            >
              <Icon name={item.icon} size={21} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

export default App;
