
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  initializeData,
  saveData,
  requestPersistentStorage,
} from "../data/storage";

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [data, setData] = useState(() => initializeData());
  const dataRef = useRef(data);
  const lastSavedRef = useRef(data);

  useEffect(() => {
    dataRef.current = data;
    if (lastSavedRef.current === data) {
      return;
    }

    const saved = saveData(data);
    if (saved) {
      lastSavedRef.current = data;
    } else {
      console.error("Your latest changes may not have been saved.");
    }
  }, [data]);

  useEffect(() => {
    requestPersistentStorage();
  }, []);

  const updateData = useCallback((updater) => {
    setData((current) => {
      const next =
        typeof updater === "function" ? updater(current) : updater;

      return next;
    });
  }, []);

  // Atomically compute next state and persist it once synchronously
  const commitData = useCallback((updater) => {
    const current = dataRef.current;
    const next = typeof updater === "function" ? updater(current) : updater;
    if (next === current) return;

    const saved = saveData(next);
    if (saved) {
      lastSavedRef.current = next;
    } else {
      console.error("Your latest changes may not have been saved.");
    }
    dataRef.current = next;
    setData(next);
  }, []);

  const replaceData = useCallback((nextData) => {
    const saved = saveData(nextData);

    if (!saved) {
      throw new Error(
        "Could not save the imported data. Your existing data was not replaced."
      );
    }

    lastSavedRef.current = nextData;
    dataRef.current = nextData;
    setData(nextData);
  }, []);

  const value = useMemo(
    () => ({
      data,
      updateData,
      commitData,
      replaceData,
    }),
    [data, updateData, commitData, replaceData]
  );

  return (
    <StoreContext.Provider value={value}>
      {children}
    </StoreContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFitness() {
  const context = useContext(StoreContext);

  if (!context) {
    throw new Error("useFitness must be used inside StoreProvider.");
  }

  return context;
}
