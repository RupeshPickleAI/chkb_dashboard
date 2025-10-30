import React, { useRef, useState } from "react";
import { useReportsApi } from "../utils/reportsapi";
import { Upload, BarChart3, FileDown, FileText, Calendar, X, ChevronLeft, ChevronRight } from "lucide-react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

/* ---------- Reusable Modal ---------- */
function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-white rounded-xl shadow-2xl w-[96vw] max-w-6xl max-h-[85vh] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button
            onClick={onClose}
            className="p-2 rounded hover:bg-gray-100 transition"
            aria-label="Close"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-4 overflow-auto">{children}</div>
        {footer ? <div className="px-5 py-3 border-t bg-gray-50">{footer}</div> : null}
      </div>
    </div>
  );
}

function cellText(v) {
  if (v == null) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export default function Reports() {
  const {
    uploading,
    lastUploadAt,
    uploadMasterFile,
    getInsights,
    getInsightsCSV,
    getReconciliation,
    getReconciliationCSV,
    getLogsPage,     // <- new (view)
    getLogsCSVAll,   // <- new (download full)
  } = useReportsApi();

  const fileInputRef = useRef(null);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [tableOpen, setTableOpen] = useState(false);
  const [tableTitle, setTableTitle] = useState("Preview");
  const [cols, setCols] = useState([]);
  const [rows, setRows] = useState([]);

  const [loadingInsights, setLoadingInsights] = useState(false);
  const [loadingRecon, setLoadingRecon] = useState(false);

  // Logs view/download state
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logsPage, setLogsPage] = useState(1);
  const [logsPageSize, setLogsPageSize] = useState(10);
  const [logsTotalPages, setLogsTotalPages] = useState(1);

  const pickFile = () => fileInputRef.current?.click();

  const handleUploadChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    toast.info(`📤 Uploading ${file.name}...`);
    const ok = await uploadMasterFile(file);
    if (ok) toast.success("✅ Master report uploaded successfully!");
    else toast.error("❌ Upload failed. Please try again.");

    e.target.value = "";
  };

  const triggerCSVDownload = (csv, filename) => {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleInsights = async () => {
    try {
      if (!fromDate || !toDate) {
        toast.warn("⚠️ Please select both From and To dates.");
        return;
      }
      setLoadingInsights(true);

      const { columns, rows } = await getInsights({ startDate: fromDate, endDate: toDate });
      setCols(columns);
      setRows(rows);
      setTableTitle(`Insights Preview (${fromDate} → ${toDate})`);
      setTableOpen(true);

      const { csv, filename } = await getInsightsCSV({ startDate: fromDate, endDate: toDate });
      triggerCSVDownload(csv, filename);

      toast.success("✅ Insights loaded & CSV downloaded!");
    } catch (err) {
      toast.error(`❌ ${err.message || "Failed to load insights"}`);
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleReconciliation = async () => {
    try {
      setLoadingRecon(true);

      const { columns, rows } = await getReconciliation();
      setCols(columns);
      setRows(rows);
      setTableTitle("Reconciliation Preview");
      setTableOpen(true);

      const { csv, filename } = await getReconciliationCSV();
      triggerCSVDownload(csv, filename);

      toast.success("✅ Reconciliation loaded & CSV downloaded!");
    } catch (err) {
      toast.error(`❌ ${err.message || "Failed to load reconciliation"}`);
    } finally {
      setLoadingRecon(false);
    }
  };

  /** Load a specific page of logs into the modal (no download) */
  const loadLogsPageOnly = async (page) => {
    setLoadingLogs(true);
    try {
      const { columns, rows, pageInfo } = await getLogsPage({ page, pageSize: logsPageSize });
      setCols(columns);
      setRows(rows);
      setLogsPage(pageInfo.page);
      setLogsTotalPages(pageInfo.totalPages || 1);
      setTableTitle(`Material Stock Logs (page ${pageInfo.page} / ${pageInfo.totalPages || 1})`);
      if (!tableOpen) setTableOpen(true);
    } catch (err) {
      toast.error(`❌ ${err.message || "Failed to load logs"}`);
    } finally {
      setLoadingLogs(false);
    }
  };

  /** Logs button: show current page with pagination + ALSO download full CSV (all pages) */
  const handleLogs = async () => {
    try {
      setLoadingLogs(true);

      // 1) View: show first (or current) page with API pagination
      await loadLogsPageOnly(logsPage);

      // 2) Download: aggregate ALL pages behind the scenes (no pagination UI)
      const { csv, filename } = await getLogsCSVAll();
      triggerCSVDownload(csv, filename);

      toast.success("✅ Logs loaded (paginated view) & full CSV downloaded!");
    } catch (err) {
      toast.error(`❌ ${err.message || "Failed to load logs"}`);
    } finally {
      setLoadingLogs(false);
    }
  };

  const onPrev = () => {
    if (logsPage > 1) loadLogsPageOnly(logsPage - 1);
  };
  const onNext = () => {
    if (logsPage < logsTotalPages) loadLogsPageOnly(logsPage + 1);
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-7">
        <h1 className="text-3xl font-extrabold bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-500 bg-clip-text text-transparent">
          Reports Dashboard
        </h1>
        <p className="text-gray-500 text-sm mt-1">Filter, upload, and download.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:gap-6 gap-3 bg-gray-50 border rounded-lg p-4 mb-6">
        <div className="flex items-center gap-2">
          <Calendar size={18} className="text-cyan-600" />
          <label className="text-sm font-medium">From:</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="border rounded-md px-2 py-1 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium">To:</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="border rounded-md px-2 py-1 text-sm"
          />
        </div>
        <button
          onClick={() =>
            (fromDate && toDate)
              ? toast.info(`📅 Filter set: ${fromDate} → ${toDate}`)
              : toast.warn("⚠️ Please select both From and To dates.")
          }
          className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold px-4 py-2 rounded-md"
        >
          Apply Filter
        </button>
      </div>

      <ToastContainer position="top-right" theme="colored" />

      {/* Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mb-6">
        <button
          onClick={handleInsights}
          disabled={loadingInsights}
          className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-4 rounded-xl font-semibold shadow-md transition"
        >
          <BarChart3 size={18} />
          {loadingInsights ? "Loading…" : "Download Insights (CSV) & View"}
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-6 py-4 rounded-xl font-semibold shadow-md transition"
        >
          <Upload size={18} />
          {uploading ? "Uploading…" : "Upload Master Report (CSV/XLS/XLSX)"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xls,.xlsx"
          className="hidden"
          onChange={handleUploadChange}
        />

        <button
          onClick={handleReconciliation}
          disabled={loadingRecon}
          className="flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-6 py-4 rounded-xl font-semibold shadow-md transition"
        >
          <FileDown size={18} />
          {loadingRecon ? "Loading…" : "Download Reconciliation Report"}
        </button>

        {/* Logs: view is paginated, download is full (no pagination UI) */}
        <button
          onClick={handleLogs}
          disabled={loadingLogs}
          className="flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-6 py-4 rounded-xl font-semibold shadow-md transition"
        >
          <FileText size={18} />
          {loadingLogs ? "Loading…" : "Download Log Report (All) & View Paginated"}
        </button>
      </div>

      {lastUploadAt && (
        <p className="text-xs text-gray-500">
          Last master upload: <b>{new Date(lastUploadAt).toLocaleString()}</b>
        </p>
      )}

      {/* Popup table (with pagination footer only for logs view) */}
      <Modal
        open={tableOpen}
        onClose={() => setTableOpen(false)}
        title={tableTitle}
        footer={
          rows.length > 0 && tableTitle.startsWith("Material Stock Logs") ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">
                  Page {logsPage} of {logsTotalPages}
                </span>
                <select
                  className="ml-3 border rounded px-2 py-1 text-sm"
                  value={logsPageSize}
                  onChange={(e) => {
                    const newSize = Number(e.target.value) || 10;
                    setLogsPageSize(newSize);
                    setLogsPage(1);
                    loadLogsPageOnly(1);
                  }}
                >
                  {[10, 20, 50, 100].map(s => (
                    <option key={s} value={s}>{s} / page</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={onPrev}
                  disabled={loadingLogs || logsPage <= 1}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-md border bg-white hover:bg-gray-100 disabled:opacity-50"
                >
                  <ChevronLeft size={16}/> Prev
                </button>
                <button
                  onClick={onNext}
                  disabled={loadingLogs || logsPage >= logsTotalPages}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-md border bg-white hover:bg-gray-100 disabled:opacity-50"
                >
                  Next <ChevronRight size={16}/>
                </button>
              </div>
            </div>
          ) : null
        }
      >
        <div className="max-h-[65vh] overflow-auto border rounded-lg">
          <table className="min-w-[900px] w-full text-sm">
            <thead className="bg-gray-100 sticky top-0 z-10">
              <tr>
                {cols.length === 0 ? (
                  <th className="text-left px-4 py-2 text-gray-600 font-semibold">No data</th>
                ) : (
                  cols.map((c) => (
                    <th key={c} className="text-left px-4 py-2 text-gray-700 font-semibold">
                      {c}
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-gray-500" colSpan={Math.max(1, cols.length)}>
                    No records.
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i} className={i % 2 ? "bg-white" : "bg-gray-50"}>
                    {cols.map((c) => (
                      <td key={c} className="px-4 py-2 whitespace-nowrap">
                        {cellText(r?.[c])}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
  