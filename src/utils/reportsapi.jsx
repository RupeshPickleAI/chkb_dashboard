import React, { createContext, useContext, useMemo, useState } from "react";

/** ====== ENDPOINTS (matches your tunnel) ====== */
const BASE = "https://71t58xtj-8000.inc1.devtunnels.ms";
export const MEDIA_BASE = `${BASE}/media/`;
const UPLOAD_URL    = `${BASE}/api/material-stock/`;           // POST (multipart)
const DASHBOARD_URL = `${BASE}/api/dashboard/`;                 // GET (paginated, filters)
const RECONCILE_URL = `${BASE}/api/material-comparison/`;       // GET
const LOGS_URL      = `${BASE}/api/material-stock/logs/`;       // GET (CSV or JSON)

/** ---------- CSV Helpers ---------- */
function flattenRecord(obj) {
  const flat = {};
  for (const [k, v] of Object.entries(obj ?? {})) {
    if (v == null) flat[k] = "";
    else if (Array.isArray(v))
      flat[k] = v.map(x => (typeof x === "object" ? JSON.stringify(x) : String(x))).join("; ");
    else if (typeof v === "object") flat[k] = JSON.stringify(v);
    else flat[k] = String(v);
  }
  return flat;
}

function toCSV(data) {
  let rows = [];
  if (Array.isArray(data)) rows = data;
  else if (data && typeof data === "object" && Array.isArray(data.results)) rows = data.results;
  else if (data && typeof data === "object")
    rows = Object.entries(data).map(([k, v]) =>
      typeof v === "object" ? { key: k, value: JSON.stringify(v) } : { key: k, value: v }
    );
  else rows = [{ value: String(data ?? "") }];

  const headersSet = new Set();
  const flatRows = rows.map(r => {
    const fr = flattenRecord(r || {});
    Object.keys(fr).forEach(h => headersSet.add(h));
    return fr;
  });
  const headers = Array.from(headersSet);

  const esc = (s) => {
    const needsQuote = /[",\n]/.test(String(s ?? ""));
    const escaped = String(s ?? "").replace(/"/g, '""');
    return needsQuote ? `"${escaped}"` : escaped;
  };

  return [
    headers.join(","),
    ...flatRows.map(row => headers.map(h => esc(row[h] ?? "")).join(",")),
  ].join("\n");
}

/** --- Tiny CSV parser (handles quotes) -> Array<{...}> --- */
function parseCSV(text) {
  const rows = [];
  const lines = [];
  let i = 0, field = "", inQuotes = false, current = [];

  const pushField = () => { current.push(field); field = ""; };
  const pushLine  = () => { lines.push(current); current = []; };

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } // escaped quote
        else inQuotes = false;
      } else field += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') pushField();
      else if (ch === '\n') { pushField(); pushLine(); }
      else if (ch === '\r') { /* ignore */ }
      else field += ch;
    }
    i++;
  }
  // flush last
  pushField();
  if (current.length > 1 || (current.length === 1 && current[0] !== "")) pushLine();

  if (!lines.length) return [];

  const headers = lines[0].map(h => h.trim());
  for (let r = 1; r < lines.length; r++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) obj[headers[c] || `col_${c}`] = (lines[r][c] ?? "");
    rows.push(obj);
  }
  return rows;
}

/** ---------- Normalize "next" URLs ---------- */
function normalizeNextUrl(urlLike) {
  if (!urlLike) return null;
  try {
    // Ensure we always hit our BASE (tunnel) even if server returns absolute urls
    const u = new URL(urlLike, BASE);
    return u.toString();
  } catch {
    return null;
  }
}

/** -------- Dashboard helpers (unchanged) -------- */
async function fetchAllDashboard({ startDate, endDate }) {
  const url = new URL(DASHBOARD_URL);
  if (startDate) url.searchParams.set("recorded_datetime", startDate);
  if (endDate)   url.searchParams.set("recorded_datetime", endDate);
  url.searchParams.set("page_size", "200");

  const all = [];
  let nextUrl = url.toString();

  while (nextUrl) {
    const res = await fetch(nextUrl, { headers: { Accept: "application/json" }, cache: "no-store" });
    if (!res.ok) throw new Error(`Insights fetch failed (${res.status})`);
    const data = await res.json();

    if (Array.isArray(data?.results)) {
      all.push(...data.results);
      nextUrl = normalizeNextUrl(data.next);
    } else if (Array.isArray(data)) {
      all.push(...data);
      nextUrl = null;
    } else {
      if (Array.isArray(data?.results)) all.push(...data.results);
      else all.push(data);
      nextUrl = null;
    }
  }
  return all;
}

/** -------- Reconciliation (unchanged) -------- */
async function fetchReconciliation() {
  const res = await fetch(RECONCILE_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`Reconciliation fetch failed (${res.status})`);
  const data = await res.json();
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (data && typeof data === "object") return Object.entries(data).map(([key, value]) => ({ key, value }));
  return [];
}

/** -------- LOGS: PAGE for viewing (uses API pagination) -------- */
async function fetchLogsPage({ page = 1, pageSize = 10 }) {
  const url = new URL(LOGS_URL);
  url.searchParams.set("page", String(page));
  url.searchParams.set("page_size", String(pageSize));

  // Force JSON for viewing so we can read count/next/previous
  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Logs fetch failed (${res.status})`);

  const data = await res.json();
  const results = Array.isArray(data?.results) ? data.results : (Array.isArray(data) ? data : [data]);
  const columns = results.length ? Object.keys(results[0]) : [];

  // Derive paging info if present
  const count = Number.isFinite(data?.count) ? data.count : results.length;
  const next  = normalizeNextUrl(data?.next);
  const prev  = normalizeNextUrl(data?.previous);

  // Calculate total pages if count & pageSize are known
  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  return {
    columns,
    rows: results,
    pageInfo: {
      page,
      pageSize,
      count,
      totalPages,
      hasNext: !!next,
      hasPrev: !!prev,
    },
  };
}

/** -------- LOGS: ALL pages for download (no pagination UI) -------- */
async function fetchAllLogs() {
  const pageSize = 500; // big chunks to reduce roundtrips
  let page = 1;
  const all = [];

  // We still hit JSON for robust paging (even if server can return CSV)
  // so we can follow 'next' links and aggregate everything.
  // Then we convert to one CSV for download.
  // If your API exposes a dedicated "export" endpoint, you can swap to it.
  while (true) {
    const url = new URL(LOGS_URL);
    url.searchParams.set("page", String(page));
    url.searchParams.set("page_size", String(pageSize));
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Logs fetch failed (${res.status})`);
    const data = await res.json();

    if (Array.isArray(data?.results)) {
      all.push(...data.results);
      if (!data.next) break;
      page += 1;
    } else if (Array.isArray(data)) {
      all.push(...data);
      break;
    } else {
      if (Array.isArray(data?.results)) all.push(...data.results);
      else all.push(data);
      break;
    }
  }
  return all;
}

const ReportsCtx = createContext(null);

export function ReportsProvider({ children }) {
  const [uploading, setUploading] = useState(false);
  const [lastUploadAt, setLastUploadAt] = useState(null);
  const [error, setError] = useState("");

  /** Upload CSV/XLS/XLSX (multipart) */
  const uploadMasterFile = async (file) => {
    setError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(UPLOAD_URL, { method: "POST", body: form, cache: "no-store" });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Upload failed (${res.status})`);
      }
      setLastUploadAt(Date.now());
      return true;
    } catch (e) {
      setError(e.message || "Upload failed");
      return false;
    } finally {
      setUploading(false);
    }
  };

  /** -------- INSIGHTS (View + CSV) -------- */
  const getInsights = async ({ startDate, endDate }) => {
    const rows = await fetchAllDashboard({ startDate, endDate });
    const columns = rows.length ? Object.keys(rows[0]) : [];
    return { columns, rows };
  };

  const getInsightsCSV = async ({ startDate, endDate }) => {
    const rows = await fetchAllDashboard({ startDate, endDate });
    const csv = toCSV(rows);
    const filename = `insights_${startDate || "NA"}_to_${endDate || "NA"}.csv`;
    return { csv, filename, json: rows };
  };

  /** -------- RECONCILIATION (View + CSV) -------- */
  const getReconciliation = async () => {
    const rows = await fetchReconciliation();
    const columns = rows.length ? Object.keys(rows[0]) : [];
    return { columns, rows };
  };

  const getReconciliationCSV = async () => {
    const rows = await fetchReconciliation();
    const csv = toCSV(rows);
    const filename = "reconciliation_report.csv";
    return { csv, filename, json: rows };
  };

  /** -------- LOGS (View: paginated) -------- */
  const getLogsPage = async ({ page = 1, pageSize = 10 }) => {
    return await fetchLogsPage({ page, pageSize });
  };

  /** -------- LOGS (Download: all pages aggregated) -------- */
  const getLogsCSVAll = async () => {
    const rows = await fetchAllLogs();
    const csv = toCSV(rows);
    return { csv, filename: "material_stock_logs.csv", json: rows };
  };

  const value = useMemo(
    () => ({
      uploading,
      lastUploadAt,
      error,
      uploadMasterFile,
      getInsights,
      getInsightsCSV,
      getReconciliation,
      getReconciliationCSV,
      getLogsPage,     // <- view with API pagination
      getLogsCSVAll,   // <- download all, no pagination UI
    }),
    [uploading, lastUploadAt, error]
  );

  return <ReportsCtx.Provider value={value}>{children}</ReportsCtx.Provider>;
}

/** Hook */
export const useReportsApi = () => {
  const ctx = useContext(ReportsCtx);
  if (!ctx) throw new Error("useReportsApi must be used inside <ReportsProvider>");
  return ctx;
};
