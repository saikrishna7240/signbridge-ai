import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children, requiredRole = "ADMIN" }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="loading-state">Verifying administrator session...</div>;
  }

  if (!user) {
    return (
      <Navigate
        to="/admin/login"
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  if (requiredRole && user.role !== requiredRole) {
    return (
      <div className="user-shell">
        <div className="card">
          <h2>Access Denied</h2>
          <p style={{ marginTop: "8px", color: "var(--muted)" }}>
            Administrator permissions are required to view this page.
          </p>
        </div>
      </div>
    );
  }

  return children;
}
