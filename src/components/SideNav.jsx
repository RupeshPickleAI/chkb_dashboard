import { NavLink, useLocation } from "react-router-dom";
import { Home, BarChart2, LogOut, Play, Pause, Square } from "lucide-react";
import { useDashboardState } from "../utils/dashboardState";
import { useMemo } from "react";

export default function SideNav() {
  const location = useLocation();
  const { current, loading, updating, error, start, pause, stop } = useDashboardState();

  const statusLabel = useMemo(() => {
    if (loading) return "Loading…";
    const n = current.state_name;
    if (n === "start") return "Running";
    if (n === "pause") return "Paused";
    return "Stopped";
  }, [loading, current.state_name]);

  const isOverview = location.pathname === "/";

  const handleLogout = () => {
    alert("Logging out…");
  };

  const running = current.state_name === "start";
  const paused  = current.state_name === "pause";
  const stopped = current.state_name === "stop";

  return (
    <aside
      className="
        fixed left-0 top-0 w-64 h-screen
        bg-gradient-to-b from-[#151935] via-[#1f2450] to-[#181b39]
        text-gray-200 shadow-2xl z-50
        flex flex-col overflow-y-auto
        scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-transparent
      "
    >
      <div className="p-5 flex-1">
        <div className="flex flex-col items-center mb-8">
          <img
            src='https://eimkeia.stripocdn.email/content/guids/CABINET_8270216c780e362a1fbcd636b59c67ae376eb446dc5f95e17700b638b8c3f618/images/indus_logo_dev.png'
            alt="Logo"
            className="w-[140px] max-w-full drop-shadow-lg"
          />
        </div>

        <div className="w-20 h-1 bg-gradient-to-r from-cyan-400 to-sky-500 rounded-full mx-auto mb-6" />

        <nav className="flex flex-col gap-2">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex items-center gap-3 p-3 rounded-lg text-base font-medium transition-all ${
                isActive
                  ? "bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-lg scale-[1.02]"
                  : "hover:bg-white/10 hover:text-cyan-300"
              }`
            }
          >
            <Home size={20} />
            <span>Overview</span>
          </NavLink>

          <NavLink
            to="/reports"
            className={({ isActive }) =>
              `flex items-center gap-3 p-3 rounded-lg text-base font-medium transition-all ${
                isActive
                  ? "bg-gradient-to-r from-indigo-500 to-cyan-500 text-white shadow-lg scale-[1.02]"
                  : "hover:bg-white/10 hover:text-cyan-300"
              }`
            }
          >
            <BarChart2 size={20} />
            <span>Reports</span>
          </NavLink>
        </nav>

        {isOverview && (
          <div className="mt-10 flex flex-col gap-3">
            <button
              onClick={start}
              disabled={loading || updating || running}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg font-semibold transition-all ${
                loading || updating || running
                  ? "bg-gray-500 cursor-not-allowed"
                  : "bg-green-500 hover:bg-green-600 text-white shadow-md"
              }`}
            >
              <Play size={18} /> Start
            </button>

            <button
              onClick={pause}
              disabled={loading || updating || paused}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg font-semibold transition-all ${
                loading || updating || paused
                  ? "bg-gray-500 cursor-not-allowed"
                  : "bg-yellow-500 hover:bg-yellow-600 text-white shadow-md"
              }`}
            >
              <Pause size={18} /> Pause
            </button>

            <button
              onClick={stop}
              disabled={loading || updating || stopped}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg font-semibold transition-all ${
                loading || updating || stopped
                  ? "bg-gray-500 cursor-not-allowed"
                  : "bg-red-500 hover:bg-red-600 text-white shadow-md"
              }`}
            >
              <Square size={18} /> Stop
            </button>

            {error ? (
              <div className="text-xs text-red-300 mt-1 px-2">{error}</div>
            ) : null}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 left-0 w-full px-5 py-4 border-t border-white/10 bg-[#181b39]">
        <button
          onClick={handleLogout}
          className="
            flex items-center justify-center gap-2 w-full py-2.5
            rounded-lg text-white font-semibold
            bg-gradient-to-r from-pink-500 via-red-500 to-orange-400
            hover:opacity-90 hover:scale-[1.03] transition-all shadow-md
          "
        >
          <LogOut size={18} />
          Logout
        </button>
      </div>
    </aside>
  );
}
