import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from "react";
import { useDashboardApi, MEDIA_BASE } from "../utils/dashboardapi";
import { useDashboardState } from "../utils/dashboardState";

/* ---------- Stream helpers ---------- */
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

/* ---------- Modal ---------- */
function ImageModal({ open, onClose, images = [] }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h3 className="text-xl font-semibold">Image Preview</h3>
          <button onClick={onClose} className="px-3 py-1.5 rounded-md bg-gray-900 text-white">
            Close
          </button>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[75vh] overflow-auto">
          {images.map((src, idx) => (
            <div key={idx} className="rounded-xl overflow-hidden border shadow-sm">
              <img src={src} alt={`preview-${idx}`} className="w-full h-[60vh] object-contain bg-black" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- Live tile ---------- */
function LiveFrame({ title, src }) {
  const has = !!src;
  return (
    <div className="rounded-2xl overflow-hidden border shadow-md bg-gray-900">
      <div className="relative">
        {has ? (
          <img
            src={src}
            alt={title}
            className="w-full h-44 object-cover opacity-90"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src =
                "data:image/svg+xml;utf8," +
                encodeURIComponent(
                  `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='200'><rect width='100%' height='100%' fill='#111'/><text x='50%' y='50%' fill='#888' font-family='Arial' font-size='14' text-anchor='middle' dominant-baseline='middle'>No stream</text></svg>`
                );
            }}
          />
        ) : (
          <div className="w-full h-44 grid place-items-center bg-gray-900">
            <div className="h-10 w-32 rounded-md border-2 border-dashed border-gray-600 grid place-items-center">
              <span className="text-[10px] uppercase tracking-wider text-gray-500">No stream</span>
            </div>
          </div>
        )}
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent p-3">
          <p className="text-white/90 text-sm font-medium">{title}</p>
        </div>
      </div>
    </div>
  );
}

/* ---------- LiveTiles with own polling + manual refresh via ref ---------- */
const LiveTiles = forwardRef(function LiveTiles(
  { titles, intervalMs = 800, onTick },
  ref
) {
  const [frames, setFrames] = useState([null, null, null, null]);
  const [error, setError] = useState("");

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

      setFrames((prev) => busted.map((u, i) => u ?? prev[i] ?? null));
      setError("");
      onTick?.(ts);
      return true;
    } catch (e) {
      setError(e.message || "Failed to fetch");
      return false;
    }
  }, [onTick]);

  useImperativeHandle(ref, () => ({ refresh: () => pollOnce() }), [pollOnce]);

  useEffect(() => {
    let mounted = true;
    (async () => { if (mounted) await pollOnce(); })();
    const t = setInterval(pollOnce, intervalMs);
    return () => { mounted = false; clearInterval(t); };
  }, [intervalMs, pollOnce]);

  return (
    <>
      {error && (
        <div className="mb-3 px-3 py-2 rounded-md bg-red-50 text-red-700 text-sm border">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {titles.map((t, i) => (
          <LiveFrame key={t} title={t} src={frames[i]} />
        ))}
      </div>
    </>
  );
});

/* ---------- Helpers ---------- */
function toMediaUrl(path) {
  if (!path) return null;
  const s = String(path);
  if (/^https?:\/\//i.test(s)) return s;
  const clean = s.startsWith("/") ? s.slice(1) : s;
  return `${MEDIA_BASE}${clean}`;
}
const toDisplayValidation = (v) => (v === null || v === "Null" ? "Pending" : v);

/* ---------- MAIN ---------- */
export default function Dashboard() {
  const titles = ["Front View - L", "Top View - L", "Front View - R", "Top View - R"];

  // live tiles: timestamp & manual refresh
  const [lastUpdated, setLastUpdated] = useState(null);
  const liveRef = useRef(null);

  // trigger one refresh when start/pause/stop changes
  const { current } = useDashboardState();
  useEffect(() => {
    liveRef.current?.refresh?.();
  }, [current.state_name]);

  // table data (now auto-polls in provider)
  const { results, loading, error, putRow } = useDashboardApi();

  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({
    sku: "",
    name: "",
    front_box_count: 0,
    top_box_count: 0,
    total_pallet_count: 0,
    auditor_validation: "Pending",
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [modalImages, setModalImages] = useState([]);
  const openImages = (imgs) => { setModalImages(imgs); setModalOpen(true); };

  const beginEdit = (row) => {
    setEditingId(row.id);
    setDraft({
      sku: row.sku || "",
      name: row.name || "",
      front_box_count: row.front_box_count ?? 0,
      top_box_count: row.top_box_count ?? 0,
      total_pallet_count: row.total_pallet_count ?? 0,
      auditor_validation: toDisplayValidation(row.auditor_validation),
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft({ sku: "", name: "", front_box_count: 0, top_box_count: 0, total_pallet_count: 0, auditor_validation: "Pending" });
  };

  const submitEdit = async (row) => { await putRow(row.id, draft, row); cancelEdit(); };

  const sortedResults = useMemo(() => {
    const isPending = (v) => toDisplayValidation(v) === "Pending";
    return (results || []).slice().sort((a, b) => (isPending(a.auditor_validation) ? 0 : 1) - (isPending(b.auditor_validation) ? 0 : 1));
  }, [results]);

  return (
    <div className="p-6">
      {/* Header for stream + manual refresh for tiles */}
      <div className="mb-2 flex items-center justify-between">
        <div className="text-xs text-gray-500">
          {lastUpdated ? `Updated: ${new Date(lastUpdated).toLocaleTimeString()}` : ""}
        </div>
        <button
          onClick={() => liveRef.current?.refresh?.()}
          className="text-xs px-3 py-1 rounded-md bg-sky-600 text-white hover:bg-sky-700 transition"
          title="Refresh live streams now"
        >
          Refresh Streams
        </button>
      </div>

      {/* Live tiles */}
      <LiveTiles ref={liveRef} titles={titles} intervalMs={800} onTick={setLastUpdated} />

      {/* ===== Table (auto-updating via provider) ===== */}
      <div className="mt-7 bg-white rounded-2xl shadow-xl border overflow-hidden">
        {error && <div className="px-5 py-3 text-red-600 text-sm border-b bg-red-50">{error}</div>}
        <div className="max-h-[70vh] overflow-y-auto">
          <table className="min-w-[1000px] w-full table-fixed align-middle">
            <thead className="bg-gray-50 text-xs uppercase tracking-wide">
              <tr>
                {["Bin ID","SKU","Name","Front Box Count","Top Box Count","Total Count","Auditor Validation","Image"].map((h) => (
                  <th key={h} className="text-center px-4 py-3 font-bold text-gray-800 whitespace-nowrap text-lg">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y text-center text-lg">
              {loading ? (
                <tr><td className="py-6 text-gray-500" colSpan={8}>Loading…</td></tr>
              ) : (sortedResults.length === 0 ? (
                <tr><td className="py-6 text-gray-500" colSpan={8}>No data.</td></tr>
              ) : (
                sortedResults.map((row, idx) => {
                  const isEditingRow = editingId === row.id;
                  const imgA = toMediaUrl(row.image1);
                  const imgB = toMediaUrl(row.image2);
                  const images = [imgA, imgB].filter(Boolean);
                  const valDisplay = toDisplayValidation(row.auditor_validation);

                  return (
                    <tr key={row.id} className={idx % 2 ? "bg-white" : "bg-gray-50/50"}>
                      <td className="px-4 py-3 font-medium text-gray-800">{row.bin_id}</td>
                      <td className="px-4 py-3">
                        {isEditingRow ? (
                          <input className="px-2 py-1 rounded-md border w-36" value={draft.sku} onChange={(e) => setDraft((d) => ({ ...d, sku: e.target.value }))} />
                        ) : row.sku}
                      </td>
                      <td className="px-4 py-3">
                        {isEditingRow ? (
                          <input className="px-2 py-1 rounded-md border w-44" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
                        ) : row.name}
                      </td>
                      <td className="px-4 py-3">
                        {isEditingRow ? (
                          <input type="number" className="px-2 py-1 rounded-md border w-24" value={draft.front_box_count} onChange={(e) => setDraft((d) => ({ ...d, front_box_count: e.target.value }))} />
                        ) : row.front_box_count}
                      </td>
                      <td className="px-4 py-3">
                        {isEditingRow ? (
                          <input type="number" className="px-2 py-1 rounded-md border w-24" value={draft.top_box_count} onChange={(e) => setDraft((d) => ({ ...d, top_box_count: e.target.value }))} />
                        ) : row.top_box_count}
                      </td>
                      <td className="px-4 py-3">
                        {isEditingRow ? (
                          <input type="number" className="px-2 py-1 rounded-md border w-24" value={draft.total_pallet_count} onChange={(e) => setDraft((d) => ({ ...d, total_pallet_count: e.target.value }))} />
                        ) : row.total_pallet_count}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          {isEditingRow ? (
                            <>
                              <select className="px-2 py-1 border rounded-md text-base" value={draft.auditor_validation} onChange={(e) => setDraft((d) => ({ ...d, auditor_validation: e.target.value }))}>
                                <option>Pending</option>
                                <option>Approved</option>
                                <option>Rejected</option>
                              </select>
                              <button
                                onClick={() => { (async () => { await putRow(row.id, draft, row); })(); setEditingId(null); }}
                                className="px-3 py-1.5 text-sm rounded-md bg-emerald-600 text-white"
                              >
                                Submit
                              </button>
                              <button onClick={cancelEdit} className="px-3 py-1.5 text-sm rounded-md bg-gray-200 text-gray-900">Cancel</button>
                            </>
                          ) : (
                            <>
                              <span
                                className={[
                                  "px-2.5 py-1 text-xs font-semibold rounded-full whitespace-nowrap",
                                  valDisplay === "Approved" ? "bg-green-100 text-green-800" :
                                  valDisplay === "Rejected" ? "bg-red-100 text-red-700" :
                                  valDisplay === "In-Review" ? "bg-amber-100 text-amber-800" :
                                  "bg-gray-100 text-gray-700",
                                ].join(" ")}
                              >
                                {valDisplay}
                              </span>
                              <button onClick={() => beginEdit(row)} className="px-3 py-1.5 text-sm rounded-md bg-blue-600 text-white">Edit</button>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <button onClick={() => openImages(images)} className="group">
                          <div className="flex flex-wrap gap-3 justify-center">
                            {images.slice(0, 2).map((src, i) => (
                              <img key={i} src={src} alt={`thumb-${i}`} className="w-14 h-14 sm:w-16 sm:h-16 object-cover rounded-xl border border-gray-200 shadow-sm" />
                            ))}
                          </div>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ImageModal open={modalOpen} onClose={() => setModalOpen(false)} images={modalImages} />
    </div>
  );
}

