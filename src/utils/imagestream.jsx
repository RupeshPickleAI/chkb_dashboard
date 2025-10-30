import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";

const BASE = "https://71t58xtj-8000.inc1.devtunnels.ms";
const STREAM_URL = `${BASE}/api/dashboard_image_stream/`;

function toFullUrl(pathLike) {
  if (!pathLike) return null;
  const s = String(pathLike);
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith("/")) return `${BASE}${s}`;
  return `${BASE}/${s}`;
}

function normalizePayload(anyObj) {
  const obj = anyObj?.data && typeof anyObj.data === "object" ? anyObj.data : anyObj;
  if (!obj || typeof obj !== "object") return [null, null, null, null];

  const frontL = obj.front_view_L || obj.front_L || obj.front_left;
  const topL   = obj.top_view_L   || obj.top_L   || obj.top_left;
  const frontR = obj.front_view_R || obj.front_R || obj.front_right;
  const topR   = obj.top_view_R   || obj.top_R   || obj.top_right;

  return [toFullUrl(frontL), toFullUrl(topL), toFullUrl(frontR), toFullUrl(topR)];
}

function withBust(url, ts) {
  if (!url) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}ts=${ts}`;
}

const ImageStreamCtx = createContext(null);

export function ImageStreamProvider({ children, intervalMs = 800 }) {
  const [frames, setFrames] = useState([null, null, null, null]);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const timerRef = useRef(null);
  const cancelledRef = useRef(false);

  const pollOnce = useCallback(async () => {
    try {
      const res = await fetch(STREAM_URL, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      const urls = normalizePayload(data);

      const ts = Date.now();
      const busted = urls.map((u) => (u ? withBust(u, ts) : null));

      if (!cancelledRef.current) {
        setFrames((prev) => busted.map((u, i) => u ?? prev[i] ?? null));
        setLastUpdated(ts);
        setError("");
      }
      return true;
    } catch (e) {
      if (!cancelledRef.current) setError(e.message || "Failed to fetch");
      return false;
    }
  }, []);

  // expose single re-poll
  const refresh = useCallback(() => pollOnce(), [pollOnce]);

  useEffect(() => {
    cancelledRef.current = false;

    // first tick + interval
    pollOnce();
    timerRef.current = setInterval(pollOnce, intervalMs);

    return () => {
      cancelledRef.current = true;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [intervalMs, pollOnce]);

  const value = useMemo(
    () => ({ frames, error, lastUpdated, refresh }),
    [frames, error, lastUpdated, refresh]
  );

  return <ImageStreamCtx.Provider value={value}>{children}</ImageStreamCtx.Provider>;
}

export const useImageStream = () => {
  const ctx = useContext(ImageStreamCtx);
  if (!ctx) throw new Error("useImageStream must be used within <ImageStreamProvider>");
  return ctx;
};
