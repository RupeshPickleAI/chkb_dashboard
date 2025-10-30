import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const BASE = "https://71t58xtj-8000.inc1.devtunnels.ms";
const STATE_URL = `${BASE}/api/dashboard_state/`; // list endpoint

const DashboardStateCtx = createContext(null);

/** Normalize a single item from the list */
function normalizeItem(item) {
  return {
    id: item.id,
    state_name: String(item.state_name || "").toLowerCase(),
    is_active: Boolean(item.is_active),
  };
}

/** From the list, derive the current (prefer the active one) */
function computeCurrent(list) {
  const active = list.find((s) => s.is_active);
  if (active) return active;
  // fallback preference order: stop > start > pause > first
  return (
    list.find((s) => s.state_name === "stop") ||
    list.find((s) => s.state_name === "start") ||
    list.find((s) => s.state_name === "pause") ||
    { id: null, state_name: "stop", is_active: false }
  );
}

export function DashboardStateProvider({ children, autoRefreshMs = 0 }) {
  const [states, setStates] = useState([]); // full list from GET
  const [current, setCurrent] = useState({
    id: null,
    state_name: "stop",
    is_active: false,
  });
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  /** GET list */
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(STATE_URL, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`GET ${res.status}`);
      const json = await res.json();
      if (!Array.isArray(json)) throw new Error("GET expected an array");
      const list = json.map(normalizeItem);
      setStates(list);
      setCurrent(computeCurrent(list));
    } catch (e) {
      setError(e.message || "Failed to fetch dashboard state");
    } finally {
      setLoading(false);
    }
  }, []);

  /** PUT only the clicked state_name (single request) -> is_active: true */
  const putOne = useCallback(
    async (targetStateName) => {
      const name = String(targetStateName || "").toLowerCase();
      if (!states.length) await refresh(); // ensure list loaded

      const list = states.length ? states : [];
      const target = list.find((s) => s.state_name === name);
      if (!target) {
        setError(`State "${name}" not found on server`);
        return false;
      }

      // Optimistic: mark current to the target (without touching others)
      setUpdating(true);
      setError("");
      setCurrent({ ...target, is_active: true });

      try {
        const res = await fetch(`${STATE_URL}${target.id}/`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            id: target.id,
            state_name: target.state_name,
            is_active: true,
          }),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          throw new Error(text || `PUT ${res.status}`);
        }

        // Re-fetch to stay authoritative
        await refresh();
        return true;
      } catch (e) {
        setError(e.message || "Failed to update dashboard state");
        // Roll back by reloading from server
        await refresh();
        return false;
      } finally {
        setUpdating(false);
      }
    },
    [states, refresh]
  );

  const start = useCallback(() => putOne("start"), [putOne]);
  const pause = useCallback(() => putOne("pause"), [putOne]);
  const stop = useCallback(() => putOne("stop"), [putOne]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Optional background refresh
  useEffect(() => {
    if (!autoRefreshMs) return;
    const t = setInterval(refresh, autoRefreshMs);
    return () => clearInterval(t);
  }, [autoRefreshMs, refresh]);

  const value = useMemo(
    () => ({ states, current, loading, updating, error, refresh, start, pause, stop }),
    [states, current, loading, updating, error, refresh, start, pause, stop]
  );

  return (
    <DashboardStateCtx.Provider value={value}>
      {children}
    </DashboardStateCtx.Provider>
  );
}

export const useDashboardState = () => {
  const ctx = useContext(DashboardStateCtx);
  if (!ctx)
    throw new Error(
      "useDashboardState must be used within <DashboardStateProvider>"
    );
  return ctx;
};
