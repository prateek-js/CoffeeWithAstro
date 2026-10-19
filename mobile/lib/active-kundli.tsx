import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import { listKundlis, type Kundli } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const ACTIVE_KUNDLI_KEY = "coffeewithastro_active_kundli";

/**
 * Mirrors web's `getActiveKundliId` + `/dashboard/daily-brew` fallback: the
 * chosen kundli if it still exists, otherwise the most recently created one,
 * otherwise nothing.
 */
export function resolveActiveKundli(kundlis: Kundli[], storedId: string | null): Kundli | null {
  if (storedId) {
    const stored = kundlis.find((k) => k.id === storedId);
    if (stored) return stored;
  }
  if (kundlis.length === 0) return null;
  return kundlis.reduce((latest, k) => (k.createdAt > latest.createdAt ? k : latest));
}

export interface ActiveKundliContextValue {
  kundlis: Kundli[];
  activeKundli: Kundli | null;
  loading: boolean;
  error: string | null;
  setActiveKundliId: (id: string) => void;
  reload: () => Promise<void>;
}

const ActiveKundliContext = createContext<ActiveKundliContextValue | null>(null);

export function ActiveKundliProvider({ children }: PropsWithChildren) {
  const { token } = useAuth();
  const [kundlis, setKundlis] = useState<Kundli[]>([]);
  const [storedId, setStoredId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(ACTIVE_KUNDLI_KEY)
      .then((value) => setStoredId(value))
      .catch(() => {});
  }, []);

  const reload = useCallback(async () => {
    if (!token) {
      setKundlis([]);
      setLoading(false);
      return;
    }
    setError(null);
    try {
      setKundlis(await listKundlis(token));
    } catch {
      setError("Failed to load your kundlis. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // Inner IIFE keeps setState out of the effect body's synchronous path.
    (async () => {
      await reload();
    })();
  }, [reload]);

  const setActiveKundliId = useCallback((id: string) => {
    setStoredId(id);
    SecureStore.setItemAsync(ACTIVE_KUNDLI_KEY, id).catch(() => {});
  }, []);

  const value = useMemo<ActiveKundliContextValue>(
    () => ({
      kundlis,
      activeKundli: resolveActiveKundli(kundlis, storedId),
      loading,
      error,
      setActiveKundliId,
      reload,
    }),
    [kundlis, storedId, loading, error, setActiveKundliId, reload],
  );

  return <ActiveKundliContext.Provider value={value}>{children}</ActiveKundliContext.Provider>;
}

export function useActiveKundli(): ActiveKundliContextValue {
  const ctx = useContext(ActiveKundliContext);
  if (!ctx) throw new Error("useActiveKundli must be used inside <ActiveKundliProvider>");
  return ctx;
}
