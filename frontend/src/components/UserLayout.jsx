import { Link } from "react-router-dom";
import { Hand, LogOut, Shield } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function UserLayout({ children }) {
  const { isAdmin, logout } = useAuth();

  return (
    <div className="user-shell">
      <header className="user-topbar">
        <Link to="/" className="brand-link">
          <div className="brand-mark">
            <Hand size={22} />
          </div>
          <div className="brand-text">
            <strong>SignBridge AI</strong>
            <span>Real-Time Sign Language Communication</span>
          </div>
        </Link>

        <nav className="topbar-nav">
          {isAdmin ? (
            <>
              <Link to="/admin" className="btn btn-primary btn-sm">
                <Shield size={15} />
                Admin Dashboard
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={logout}
              >
                <LogOut size={15} />
                Logout
              </button>
            </>
          ) : (
            <Link to="/admin/login" className="btn btn-secondary btn-sm">
              <Shield size={15} />
              Admin Login
            </Link>
          )}
        </nav>
      </header>

      <main>{children}</main>

      <footer className="user-footer">
        <span>SignBridge AI — Computer Vision &amp; ML Communication Assistant</span>
        <span>MediaPipe + Random Forest + Web Speech API</span>
      </footer>
    </div>
  );
}
