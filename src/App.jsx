// src/App.jsx
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import SideNav from "./components/SideNav";
import Dashboard from "./pages/Dashboard";
import Reports from "./pages/Reports";
import { ReportsProvider } from "./utils/reportsapi";
import { DashboardProvider } from "./utils/dashboardapi";
import { ImageStreamProvider } from "./utils/imagestream";
import { DashboardStateProvider } from "./utils/dashboardState"; // <-- add this

export default function App() {
  return (
    <Router>
      <DashboardStateProvider> {/* <-- wrap EVERYTHING that needs useDashboardState */}
        <DashboardProvider>
          <ReportsProvider>
            <ImageStreamProvider intervalMs={800}>
              <div className="flex">
                <SideNav /> {/* now inside provider */}
                <div className="flex-1 bg-gray-100 min-h-screen pl-64">
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/reports" element={<Reports />} />
                  </Routes>
                </div>
              </div>
            </ImageStreamProvider>
          </ReportsProvider>
        </DashboardProvider>
      </DashboardStateProvider>
    </Router>
  );
}
