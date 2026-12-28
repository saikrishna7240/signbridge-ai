import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Camera,
  Cpu,
  Database,
  ExternalLink,
  Hand,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_ITEMS = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/gestures", label: "Gestures", icon: Hand },
  { to: "/admin/collect", label: "Dataset Collection", icon: Camera },
  { to: "/admin/dataset", label: "Dataset Management", icon: Database },
  { to: "/admin/training", label: "Model Training", icon: Cpu },
  { to: "/admin/evaluation", label: "Model Evaluation", icon: BarChart3 },
  { to: "/admin/versions", label: "Model Versions", icon: Layers },
  { to: "/admin/history", label: "Training History", icon: History },
  { to: "/admin/profile", label: "Profile & Settings", icon: Settings },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.end
        ? location.pathname === item.to
        : location.pathname.startsWith(item.to)
    ) || NAV_ITEMS[0];

  return (
    <div className="admin-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="admin-brand">
          <div className="brand-mark">
            <Activity size={20} />
          </div>
          <div>
            <strong>SignBridge</strong>
            <span>ML Admin Console</span>
          </div>
        </div>

        <nav className="admin-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `admin-nav-item ${isActive ? "active" : ""}`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="admin-sidebar-foot">
          <Link to="/" className="admin-nav-item">
            <ExternalLink size={17} />
            <span>User Recognition View</span>
          </Link>
          <button
            type="button"
            className="admin-nav-item"
            style={{ background: "transparent", border: 0, cursor: "pointer", width: "100%", textAlign: "left" }}
            onClick={logout}
          >
            <LogOut size={17} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation"
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <span className="admin-topbar-title">{currentNav.label}</span>
          </div>

          <div className="admin-topbar-right">
            <span className="badge badge-success">ADMIN</span>
            <span className="user-pill">{user?.name}</span>
          </div>
        </header>

        <div className="admin-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
