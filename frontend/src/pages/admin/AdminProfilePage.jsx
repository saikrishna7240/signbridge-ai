import { useEffect, useState } from "react";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import StatusBadge from "../../components/StatusBadge";

export default function AdminProfilePage() {
  const { user, refreshUser } = useAuth();

  const [name, setName] = useState(user?.name || "");
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const [health, setHealth] = useState(null);

  useEffect(() => {
    loadHealth();
  }, []);

  async function loadHealth() {
    try {
      const res = await apiRequest("/health");
      setHealth(res);
    } catch (err) {
      setHealth({ status: "degraded", error: err.message });
    }
  }

  async function handleProfileUpdate(e) {
    e.preventDefault();
    setProfileMsg("");
    setProfileErr("");
    setSavingProfile(true);
    try {
      const res = await apiRequest("/api/auth/me", {
        method: "PATCH",
        body: { name },
      });
      refreshUser(res.data.user);
      setProfileMsg("Profile updated.");
    } catch (err) {
      setProfileErr(err.message || "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordChange(e) {
    e.preventDefault();
    setPwMsg("");
    setPwErr("");
    setSavingPw(true);
    try {
      await apiRequest("/api/auth/me/password", {
        method: "PATCH",
        body: { currentPassword, newPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setPwMsg("Password updated successfully.");
    } catch (err) {
      setPwErr(err.message || "Failed to update password");
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">ACCOUNT &amp; DIAGNOSTICS</p>
          <h1>Admin Profile &amp; Settings</h1>
          <p>Update administrator account credentials and inspect connected services.</p>
        </div>
      </div>

      <section className="two-col">
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <h2 style={{ fontSize: "18px" }}>Administrator Profile</h2>
          {profileErr && <div className="alert alert-error">{profileErr}</div>}
          {profileMsg && <div className="alert alert-success">{profileMsg}</div>}

          <form style={{ display: "flex", flexDirection: "column", gap: "12px" }} onSubmit={handleProfileUpdate}>
            <div className="field-group">
              <label className="field-label">Email</label>
              <input className="input" value={user?.email || ""} disabled />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="admin-name">
                Display Name
              </label>
              <input
                id="admin-name"
                className="input"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              {savingProfile ? "Saving..." : "Update Profile"}
            </button>
          </form>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <h2 style={{ fontSize: "18px" }}>Change Password</h2>
          {pwErr && <div className="alert alert-error">{pwErr}</div>}
          {pwMsg && <div className="alert alert-success">{pwMsg}</div>}

          <form style={{ display: "flex", flexDirection: "column", gap: "12px" }} onSubmit={handlePasswordChange}>
            <div className="field-group">
              <label className="field-label" htmlFor="curr-pw">
                Current Password
              </label>
              <input
                id="curr-pw"
                type="password"
                className="input"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="new-pw">
                New Password (min 8 chars)
              </label>
              <input
                id="new-pw"
                type="password"
                className="input"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-secondary" disabled={savingPw}>
              {savingPw ? "Updating..." : "Change Password"}
            </button>
          </form>
        </div>
      </section>

      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
          <h2 style={{ fontSize: "18px" }}>Service Health Diagnostics</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadHealth}>
            Re-check
          </button>
        </div>

        {health ? (
          <div className="stats-grid">
            <div className="stat-card">
              <span className="stat-card-head">Express API</span>
              <div>
                <StatusBadge status={health.services?.express || "unknown"} />
              </div>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">PostgreSQL Database</span>
              <div>
                <StatusBadge status={health.services?.database || "unknown"} />
              </div>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">Python ML Microservice</span>
              <div>
                <StatusBadge status={health.services?.mlService || "unknown"} />
              </div>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">Loaded Model Version</span>
              <div className="stat-value" style={{ fontSize: "20px" }}>
                {health.activeModelVersion || "None"}
              </div>
            </div>
          </div>
        ) : (
          <div className="loading-state">Checking service health...</div>
        )}
      </section>
    </>
  );
}
