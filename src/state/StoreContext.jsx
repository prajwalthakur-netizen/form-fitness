
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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

  useEffect(() => {
    const saved = saveData(data);

    if (!saved) {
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

  const replaceData = useCallback((nextData) => {
    const saved = saveData(nextData);

    if (!saved) {
      throw new Error(
        "Could not save the imported data. Your existing data was not replaced."
      );
    }

    setData(nextData);
  }, []);

  const value = useMemo(
    () => ({
      data,
      updateData,
      replaceData,
    }),
    [data, updateData, replaceData]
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
