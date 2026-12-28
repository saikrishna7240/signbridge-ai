import { useEffect, useState } from "react";
import { Activity, Cpu, Database, Hand, Users } from "lucide-react";
import { apiRequest } from "../../api/client";
import StatusBadge from "../../components/StatusBadge";

export default function OverviewPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadOverview();
  }, []);

  async function loadOverview() {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest("/api/admin/overview");
      setData(res.data);
    } catch (err) {
      setError(err.message || "Failed to load dashboard overview");
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div className="loading-state">Loading overview metrics...</div>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  const maxSamples = Math.max(
    1,
    ...(data.samplesPerGesture || []).map((g) => g.validSamples)
  );
  const metricsModel = data.activeModel || data.latestModel;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">SYSTEM OVERVIEW</p>
          <h1>SignBridge ML Dashboard</h1>
          <p>Live statistics from PostgreSQL and the active Random Forest model.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadOverview}>
          Refresh Stats
        </button>
      </div>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-head">
            <span>Registered Users</span>
            <Users size={17} />
          </div>
          <div className="stat-value">{data.totalUsers}</div>
          <div className="stat-hint">{data.totalAdmins} admin account(s)</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-head">
            <span>Available Gestures</span>
            <Hand size={17} />
          </div>
          <div className="stat-value">{data.availableGestures}</div>
          <div className="stat-hint">{data.totalGestures} total defined</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-head">
            <span>Training Samples</span>
            <Database size={17} />
          </div>
          <div className="stat-value">{data.totalTrainingSamples}</div>
          <div className="stat-hint">Valid 63-feature samples</div>
        </div>

        <div className="stat-card">
          <div className="stat-card-head">
            <span>Active Model</span>
            <Cpu size={17} />
          </div>
          <div className="stat-value">{data.activeModel?.version || "None"}</div>
          <div className="stat-hint">
            Latest: {data.latestModel?.version || "—"}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-head">
            <span>Last Training Status</span>
            <Activity size={17} />
          </div>
          <div>
            <StatusBadge
              status={data.lastTrainingJob?.status || (data.activeModel ? "ACTIVE" : "NONE")}
            />
          </div>
          <div className="stat-hint">
            {data.lastTrainingJob
              ? new Date(data.lastTrainingJob.startedAt).toLocaleString()
              : "Baseline model seeded"}
          </div>
        </div>
      </section>

      <section className="two-col">
        <div className="card">
          <h2 style={{ marginBottom: "14px", fontSize: "18px" }}>
            Samples per Gesture
          </h2>
          {data.samplesPerGesture.length === 0 ? (
            <div className="empty-state">No gestures configured yet.</div>
          ) : (
            <div className="bar-list">
              {data.samplesPerGesture.map((g) => (
                <div key={g.id} className="bar-row">
                  <span className="bar-label" title={g.label}>
                    {g.displayName}
                  </span>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.round((g.validSamples / maxSamples) * 100)}%`,
                        opacity: g.isEnabled ? 1 : 0.4,
                      }}
                    />
                  </div>
                  <span className="bar-count">{g.validSamples}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ marginBottom: "14px", fontSize: "18px" }}>
            Latest Evaluation Metrics
          </h2>
          {!metricsModel ? (
            <div className="empty-state">No trained model metrics recorded yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "var(--muted)", fontSize: "14px" }}>
                  Model Version: <strong>{metricsModel.version}</strong>
                </span>
                <StatusBadge status={metricsModel.isActive ? "ACTIVE" : "SAVED"} />
              </div>

              <div className="stats-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
                <div className="stat-card">
                  <span className="stat-card-head">Accuracy</span>
                  <strong className="stat-value">
                    {(metricsModel.accuracy * 100).toFixed(2)}%
                  </strong>
                </div>
                <div className="stat-card">
                  <span className="stat-card-head">F1-Score</span>
                  <strong className="stat-value">
                    {(metricsModel.f1Score * 100).toFixed(2)}%
                  </strong>
                </div>
                <div className="stat-card">
                  <span className="stat-card-head">Precision</span>
                  <strong className="stat-value">
                    {(metricsModel.precision * 100).toFixed(2)}%
                  </strong>
                </div>
                <div className="stat-card">
                  <span className="stat-card-head">Recall</span>
                  <strong className="stat-value">
                    {(metricsModel.recall * 100).toFixed(2)}%
                  </strong>
                </div>
              </div>

              <p style={{ fontSize: "13px", color: "var(--muted)" }}>
                Evaluated on {metricsModel.classCount} gesture classes ({metricsModel.sampleCount} total dataset samples). Total user recognitions: {data.totalRecognitions}.
              </p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
