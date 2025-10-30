import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

const API_BASE = "https://71t58xtj-8000.inc1.devtunnels.ms";
export const MEDIA_BASE = `${API_BASE}/media/`;
const DASHBOARD_URL = `${API_BASE}/api/dashboard/`;

const DashboardContext = createContext(null);

/** Force all "next" links to the tunnel origin (strip ports) */
function normalizeNextUrl(urlLike) {
  if (!urlLike) return null;
  try {
    const base = new URL(API_BASE);
    const u = new URL(urlLike, API_BASE); // handles relative/absolute
    u.protocol = base.protocol;
    u.hostname = base.hostname;
    u.port = ""; // drop :8000 etc
    return u.toString();
  } catch {
    return null;
  }
}

export function DashboardProvider({ children, autoRefreshMs = 1000 }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // internals used by the silent poller
  const timerRef = useRef(null);
  const inFlightRef = useRef(null);           // AbortController for overlapping requests
  const lastSigRef = useRef("");              // last signature to avoid unnecessary setState

  useEffect(() => {
    // hydrate from cache for instant UI
    const cached = localStorage.getItem("dashboardAll");
    if (cached) {
      try {
        const arr = JSON.parse(cached);
        if (Array.isArray(arr)) {
          setResults(arr);
          lastSigRef.current = signature(arr);
        }
      } catch {}
    }
    fetchAll(); // initial authoritative load
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    // background silent polling
    if (!autoRefreshMs || autoRefreshMs <= 0) return;
    timerRef.current = setInterval(fetchAllSilently, autoRefreshMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (inFlightRef.current) inFlightRef.current.abort?.();
    };
    // eslint-disable-next-line
  }, [autoRefreshMs]);

  // Create a short “signature” for a list to detect changes cheaply
  function signature(arr) {
    try {
      // IDs + a few volatile fields; adjust fields if needed
      return JSON.stringify(
        arr.map((r) => [
          r.id,
          r.sku,
          r.name,
          r.front_box_count,
          r.top_box_count,
          r.total_pallet_count,
          r.auditor_validation,
        ])
      );
    } catch {
      return "";
    }
  }

  // Fetch *all* pages into one array (authoritative, shows loading)
  const fetchAll = async () => {
    setLoading(true);
    setError("");
    try {
      const acc = await fetchPaged();
      setResults(acc);
      lastSigRef.current = signature(acc);
      localStorage.setItem("dashboardAll", JSON.stringify(acc));
    } catch (e) {
      setError(e.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  // Silent background fetch (no loading flicker; aborts overlaps; only setState if changed)
  const fetchAllSilently = async () => {
    // abort overlapping
    if (inFlightRef.current) inFlightRef.current.abort();
    const ac = new AbortController();
    inFlightRef.current = ac;

    try {
      const acc = await fetchPaged(ac.signal);
      const sig = signature(acc);
      if (sig !== lastSigRef.current) {
        lastSigRef.current = sig;
        setResults(acc);
        localStorage.setItem("dashboardAll", JSON.stringify(acc));
      }
    } catch (e) {
      if (e.name !== "AbortError") {
        // keep quiet; but if you want to surface: setError(e.message || "Poll failed");
      }
    } finally {
      if (inFlightRef.current === ac) inFlightRef.current = null;
    }
  };

  // Core pager used by both fetchers
  const fetchPaged = async (signal) => {
    let url = `${DASHBOARD_URL}?page=1&page_size=100`;
    const acc = [];
    while (url) {
      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal,
      });
      if (!res.ok) throw new Error(`Fetch failed (${res.status})`);
      const data = await res.json();
      if (Array.isArray(data.results)) acc.push(...data.results);
      url = normalizeNextUrl(data.next);
    }
    return acc;
  };

  // PUT full row (kept; triggers a single re-sync)
  const putRow = async (rowId, payload, existingRow) => {
    // optimistic update
    setResults((prev) => prev.map((r) => (r.id === rowId ? { ...r, ...payload } : r)));
    try {
      const body = {
        // non-editables
        bin_id: existingRow.bin_id,
        image1: existingRow.image1,
        image2: existingRow.image2,
        // editables
        sku: payload.sku,
        name: payload.name,
        front_box_count: Number(payload.front_box_count),
        top_box_count: Number(payload.top_box_count),
        total_pallet_count: Number(payload.total_pallet_count),
        auditor_validation: payload.auditor_validation === "Pending" ? null : payload.auditor_validation,
      };

      const res = await fetch(`${DASHBOARD_URL}${rowId}/`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Update failed (${res.status})`);

      // re-sync quickly (silent to avoid flicker)
      fetchAllSilently();
    } catch (e) {
      setError(e.message || "Update failed");
      // recover from optimistic update by reloading
      fetchAllSilently();
    }
  };

  const value = useMemo(
    () => ({
      results,
      loading,
      error,
      putRow,
      fetchAll,          // manual
      fetchAllSilently,  // manual silent
    }),
    [results, loading, error]
  );

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export const useDashboardApi = () => {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error("useDashboardApi must be used inside <DashboardProvider>");
  return ctx;
};
