import { ThemeProvider, createTheme } from "@mui/material/styles";
import {
  Suspense,
  lazy,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Icon } from "./components/Icons.jsx";
import { ModalSheet } from "./components/ModalSheet.jsx";
import { createStarterSplitData } from "./data/defaults.js";
import { getLatestExercisePerformance, cleanupExpiredSessions } from "./data/history.js";
import {
  buildSessionSummaries,
  detectSessionPRs,
  removeSessionLogs,
  upsertSessionLogs,
} from "./data/logs.js";
import { TodayScreen } from "./screens/TodayScreen.jsx";

// Lazy-load secondary screens & heavy libraries (Recharts / MUI Dialog)
// to keep cold-start parse time and RAM low on 2 GB Android devices.
const HistoryScreen = lazy(() =>
  import("./screens/HistoryScreen.jsx").then((m) => ({ default: m.HistoryScreen }))
);
const StatsScreen = lazy(() =>
  import("./screens/StatsScreen.jsx").then((m) => ({ default: m.StatsScreen }))
);
const PlanScreen = lazy(() =>
  import("./screens/PlanScreen.jsx").then((m) => ({ default: m.PlanScreen }))
);
const SettingsScreen = lazy(() =>
  import("./screens/SettingsScreen.jsx").then((m) => ({ default: m.SettingsScreen }))
);
const LiveWorkoutScreen = lazy(() =>
  import("./screens/LiveWorkoutScreen.jsx").then((m) => ({ default: m.LiveWorkoutScreen }))
);
const BackupReminderDialog = lazy(() =>
  import("./components/BackupReminderDialog.jsx").then((m) => ({
    default: m.BackupReminderDialog,
  }))
);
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

const BACKUP_REMINDER_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;

function parseIsoMs(isoString) {
  if (!isoString) return 0;
  const ms = new Date(isoString).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function shouldShowBackupReminder(settings, nowMs = Date.now()) {
  const lastBackupMs = parseIsoMs(settings?.lastBackupAt);
  const lastReminderMs = parseIsoMs(settings?.lastBackupReminderAt);

  // Never backed up and never reminded -> show initial reminder
  if (lastBackupMs === 0 && lastReminderMs === 0) {
    return true;
  }

  const latestRefMs = Math.max(lastBackupMs, lastReminderMs);
  return nowMs - latestRefMs >= BACKUP_REMINDER_INTERVAL_MS;
}

function App() {
  const { data, updateData, commitData, replaceData } = useFitness();
  const [activeTab, setActiveTab] = useState("Today");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inLiveWorkout, setInLiveWorkout] = useState(false);
  const [todayKey, setTodayKey] = useState(() => getLocalDateKey());
  const [overrideState, setOverrideState] = useState({
    date: getLocalDateKey(),
    workoutId: undefined,
  });
  const [celebrationPrs, setCelebrationPrs] = useState([]);

  const navRef = useRef(null);
  const pillRef = useRef(null);
  const scrollPositionsRef = useRef({
    Today: 0,
    History: 0,
    Stats: 0,
    Plan: 0,
    Settings: 0,
  });

  const todayIndex = getWeekdayIndex(getDateFromKey(todayKey));
  const theme = data.settings?.theme === "light" ? "light" : "dark";
  const isLightTheme = theme === "light";

  const muiTheme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: isLightTheme ? "light" : "dark",
          primary: {
            main: isLightTheme ? "#2563EB" : "#FACC15",
            contrastText: isLightTheme ? "#FFFFFF" : "#141416",
          },
          background: {
            default: isLightTheme ? "#DCE7F7" : "#111214",
            paper: isLightTheme ? "#F7FAFF" : "#1D1F23",
          },
          text: {
            primary: isLightTheme ? "#0F172A" : "#F5F5F4",
            secondary: isLightTheme ? "#3B4D66" : "#A8A8A2",
          },
        },
        shape: { borderRadius: 16 },
        typography: { fontFamily: "inherit" },
      }),
    [isLightTheme]
  );

  const [backupReminderOpen, setBackupReminderOpen] = useState(() =>
    shouldShowBackupReminder(data.settings)
  );
  // Mount each tab only once visited, then keep mounted to preserve scroll & UI state
  const [visitedTabs, setVisitedTabs] = useState(() => ({ Today: true }));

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
    document.documentElement.classList.toggle("light-theme", isLightTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", isLightTheme ? "#DCE7F7" : "#111214");
    }
    if (typeof window !== "undefined" && window.FormNative?.setTheme) {
      window.FormNative.setTheme(isLightTheme);
    }
  }, [isLightTheme]);

  // Root-level Android back button navigation (LIFO stack handles sheets/sub-views first)
  useBackHandler(inLiveWorkout && Boolean(data.activeSession), () => {
    setInLiveWorkout(false);
    navigateToView("Today");
    return true;
  });

  useBackHandler(settingsOpen && !inLiveWorkout, () => {
    navigateToView("Today");
    return true;
  });

  useBackHandler(!settingsOpen && !inLiveWorkout && activeTab !== "Today", () => {
    navigateToView("Today");
    return true;
  });

  function handleSelectOverride(workoutId) {
    setOverrideState({
      date: todayKey,
      workoutId,
    });
  }

  function handleStartWorkout(workoutId) {
    const session = buildActiveSession(data, workoutId);
    if (!session || session.exercises.length === 0) return;

    scrollPositionsRef.current[activeNavKey] = window.scrollY;
    updateData((current) => ({
      ...current,
      activeSession: session,
    }));
    setSettingsOpen(false);
    setInLiveWorkout(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function handleResumeWorkout() {
    if (!data.activeSession) return;
    scrollPositionsRef.current[activeNavKey] = window.scrollY;
    setSettingsOpen(false);
    setInLiveWorkout(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function handleEditFinishedSession(session) {
    if (!session || session.status === "skipped") return;
    const draft = buildActiveSessionFromFinished(data, session);
    if (!draft || draft.exercises.length === 0) return;

    scrollPositionsRef.current[activeNavKey] = window.scrollY;
    updateData((current) => ({
      ...current,
      activeSession: draft,
    }));
    setSettingsOpen(false);
    setInLiveWorkout(true);
    window.scrollTo({ top: 0, behavior: "instant" });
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
    let detectedPrs = [];

    commitData((current) => {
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
      const finishedAt = new Date().toISOString();

      if (isEditingExisting) {
        const updatedSession = {
          id: draft.editingSessionId,
          date: draft.date,
          startedAt: draft.startedAt,
          finishedAt,
          updatedAt: finishedAt,
          workoutId: draft.workoutId,
          workoutName: draft.workoutName,
          exerciseLogs,
        };

        const nextSessions = (current.sessions ?? []).map((s) =>
          s.id === draft.editingSessionId ? updatedSession : s
        );
        const nextLogs = upsertSessionLogs(current, updatedSession);

        return cleanupExpiredSessions({
          ...current,
          sessions: nextSessions,
          sessionLog: nextLogs.sessionLog,
          exerciseLog: nextLogs.exerciseLog,
          lastPerformance: nextLastPerformance,
          activeSession: null,
        });
      }

      const completedSession = {
        id: draft.id,
        date: draft.date,
        startedAt: draft.startedAt,
        finishedAt,
        workoutId: draft.workoutId,
        workoutName: draft.workoutName,
        exerciseLogs,
      };
      const built = buildSessionSummaries(completedSession);
      if (built) {
        detectedPrs = detectSessionPRs(
          current.exerciseLog ?? [],
          built.exerciseEntries,
          completedSession.id
        );
      }
      const nextLogs = upsertSessionLogs(current, completedSession);

      return cleanupExpiredSessions({
        ...current,
        sessions: [completedSession, ...(current.sessions ?? [])],
        sessionLog: nextLogs.sessionLog,
        exerciseLog: nextLogs.exerciseLog,
        lastPerformance: nextLastPerformance,
        activeSession: null,
      });
    });

    setInLiveWorkout(false);
    setActiveTab("Today");
    if (detectedPrs.length > 0) {
      setCelebrationPrs(detectedPrs);
    }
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
    commitData((current) => {
      const nextLogs = removeSessionLogs(current, sessionId);
      return {
        ...current,
        sessions: (current.sessions ?? []).filter((s) => s.id !== sessionId),
        sessionLog: nextLogs.sessionLog,
        exerciseLog: nextLogs.exerciseLog,
      };
    });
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
    const nowIso = new Date().toISOString();
    updateData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        lastBackupAt: nowIso,
        lastBackupReminderAt: nowIso,
      },
    }));
    setBackupReminderOpen(false);
  }

  function handleDismissBackupReminder() {
    const nowIso = new Date().toISOString();
    updateData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        lastBackupReminderAt: nowIso,
      },
    }));
    setBackupReminderOpen(false);
  }

  function handleContinueBackupReminder() {
    const nowIso = new Date().toISOString();
    updateData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        lastBackupReminderAt: nowIso,
      },
    }));
    setBackupReminderOpen(false);
    navigateToView("Settings");
  }

  function handleRememberChartExercise(exerciseId) {
    updateData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        lastChartExerciseId: exerciseId,
      },
    }));
  }

  function navigateToView(nextKey) {
    const currentKey = settingsOpen ? "Settings" : activeTab;
    if (nextKey === currentKey) return;
    scrollPositionsRef.current[currentKey] = window.scrollY;
    setVisitedTabs((prev) => (prev[nextKey] ? prev : { ...prev, [nextKey]: true }));
    if (nextKey === "Settings") {
      setSettingsOpen(true);
    } else {
      setSettingsOpen(false);
      setActiveTab(nextKey);
    }
  }

  function handleToggleTheme() {
    updateData((current) => ({
      ...current,
      settings: {
        ...current.settings,
        theme: current.settings?.theme === "light" ? "dark" : "light",
      },
    }));
  }

  const showLive = inLiveWorkout && data.activeSession;
  const activeNavKey = settingsOpen ? "Settings" : activeTab;

  // Restore saved scroll position when returning to a tab
  useLayoutEffect(() => {
    if (showLive) return;
    const savedY = scrollPositionsRef.current[activeNavKey] ?? 0;
    window.scrollTo({ top: savedY, behavior: "instant" });
  }, [activeNavKey, showLive]);

  // Measure active tab and slide the shared pill via GPU transform (layoutId-style)
  useLayoutEffect(() => {
    if (showLive) return undefined;

    function syncPill() {
      const nav = navRef.current;
      const pill = pillRef.current;
      if (!nav || !pill) return;
      const activeBtn = nav.querySelector(".nav-item.active");
      if (!activeBtn) return;

      pill.style.width = `${activeBtn.offsetWidth}px`;
      pill.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
    }

    syncPill();
    window.addEventListener("resize", syncPill);
    return () => window.removeEventListener("resize", syncPill);
  }, [activeNavKey, showLive]);

  return (
    <ThemeProvider theme={muiTheme}>
      <div className={`app ${isLightTheme ? "light-theme" : ""}`}>
      <main className={`main-content ${showLive ? "live-main" : ""}`}>
        {showLive && (
          <Suspense fallback={null}>
            <LiveWorkoutScreen
              data={data}
              activeSession={data.activeSession}
              onUpdateSession={handleUpdateActiveSession}
              onChangeExerciseUnit={handleChangeExerciseUnit}
              onFinishSession={handleFinishWorkout}
              onDiscardSession={handleDiscardActive}
              onExitToToday={() => {
                setInLiveWorkout(false);
                navigateToView("Today");
              }}
            />
          </Suspense>
        )}

        {visitedTabs.Settings && (
          <div
            className="tab-panel view-enter"
            hidden={showLive || activeNavKey !== "Settings"}
          >
            <Suspense fallback={null}>
              <SettingsScreen
                data={data}
                onToggleTheme={handleToggleTheme}
                onMarkBackedUp={handleMarkBackedUp}
                onReplaceData={replaceData}
                onBack={() => navigateToView("Today")}
              />
            </Suspense>
          </div>
        )}

        <div
          className="tab-panel view-enter"
          hidden={showLive || activeNavKey !== "Today"}
        >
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
            onGoToHistory={() => navigateToView("History")}
            onGoToPlan={() => navigateToView("Plan")}
          />
        </div>

        {visitedTabs.History && (
          <div
            className="tab-panel view-enter"
            hidden={showLive || activeNavKey !== "History"}
          >
            <Suspense fallback={null}>
              <HistoryScreen
                sessions={data.sessions}
                isActive={!showLive && activeNavKey === "History"}
                onEditSession={handleEditFinishedSession}
                onDeleteSession={handleDeleteSession}
              />
            </Suspense>
          </div>
        )}

        {visitedTabs.Stats && (
          <div
            className="tab-panel view-enter"
            hidden={showLive || activeNavKey !== "Stats"}
          >
            <Suspense fallback={null}>
              <StatsScreen
                data={data}
                rememberedChartExerciseId={data.settings?.lastChartExerciseId ?? null}
                onRememberChartExercise={handleRememberChartExercise}
              />
            </Suspense>
          </div>
        )}

        {visitedTabs.Plan && (
          <div
            className="tab-panel view-enter"
            hidden={showLive || activeNavKey !== "Plan"}
          >
            <Suspense fallback={null}>
              <PlanScreen
                data={data}
                updateData={updateData}
                onLoadStarter={handleLoadStarterSplit}
                isActive={!showLive && activeNavKey === "Plan"}
              />
            </Suspense>
          </div>
        )}
      </main>

      {!showLive && (() => {
        const navItems = [
          { label: "Today", icon: "today" },
          { label: "History", icon: "history" },
          { label: "Stats", icon: "stats" },
          { label: "Plan", icon: "plan" },
          { label: "Settings", icon: "settings" },
        ];
        const activeNavIndex = settingsOpen
          ? 4
          : Math.max(0, navItems.findIndex((i) => i.label === activeTab));

        return (
          <nav
            ref={navRef}
            className="bottom-nav"
            aria-label="Main navigation"
          >
            <span ref={pillRef} className="nav-active-pill" aria-hidden="true" />
            {navItems.map((item, idx) => {
              const isActive = idx === activeNavIndex;

              return (
                <button
                  type="button"
                  key={item.label}
                  className={`nav-item nav-item-${item.icon} ${isActive ? "active" : ""}`}
                  aria-label={item.label}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => navigateToView(item.label)}
                >
                  <span className="nav-icon-wrap" aria-hidden="true">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <span className="nav-label">{item.label}</span>
                </button>
              );
            })}
          </nav>
        );
      })()}
      <ModalSheet
        open={celebrationPrs.length > 0}
        onClose={() => setCelebrationPrs([])}
        labelledBy="pr-celebration-title"
        className="pr-celebration-sheet"
      >
        <div className="pr-celebration-head">
          <span className="pr-trophy" aria-hidden="true">🏆</span>
          <h2 id="pr-celebration-title">
            {celebrationPrs.length === 1
              ? "New personal record!"
              : `${celebrationPrs.length} new personal records!`}
          </h2>
        </div>
        <div className="pr-celebration-list">
          {celebrationPrs.map((pr, idx) => (
            <div className="pr-celebration-item" key={`${pr.exerciseId}-${pr.kind}-${idx}`}>
              <strong>{pr.name}</strong>
              <span className="muted">
                {pr.label} <strong className="pr-celebration-val">{pr.current}</strong>{" "}
                (previous {pr.previous})
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="primary-button full-button big-tap"
          onClick={() => setCelebrationPrs([])}
        >
          Nice!
        </button>
      </ModalSheet>
      {backupReminderOpen && !showLive && (
        <Suspense fallback={null}>
          <BackupReminderDialog
            open
            onContinue={handleContinueBackupReminder}
            onCancel={handleDismissBackupReminder}
          />
        </Suspense>
      )}
      </div>
    </ThemeProvider>
  );
}

export default App;
