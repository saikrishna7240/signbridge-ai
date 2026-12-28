import { useEffect, useState } from "react";
import { CheckCircle2, RotateCcw } from "lucide-react";
import { apiRequest } from "../../api/client";
import ConfirmDialog from "../../components/ConfirmDialog";
import StatusBadge from "../../components/StatusBadge";

export default function ModelVersionsPage() {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [activateTarget, setActivateTarget] = useState(null);
  const [activating, setActivating] = useState(false);

  useEffect(() => {
    loadModels();
  }, []);

  async function loadModels() {
    setLoading(true);
    try {
      const res = await apiRequest("/api/admin/models");
      setModels(res.data.models || []);
    } catch (err) {
      setError(err.message || "Failed to load model versions");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmActivate() {
    if (!activateTarget) return;
    setActivating(true);
    setError("");
    setSuccess("");
    try {
      const res = await apiRequest(
        `/api/admin/models/${activateTarget.id}/activate`,
        { method: "POST" }
      );
      setSuccess(res.message || `Model ${activateTarget.version} activated.`);
      setActivateTarget(null);
      loadModels();
    } catch (err) {
      setError(err.message || "Model activation failed");
      setActivateTarget(null);
    } finally {
      setActivating(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">RELEASE REGISTRY</p>
          <h1>Model Version Management</h1>
          <p>
            Every trained model is stored as an immutable version. Safely activate a
            new version or roll back to any previous compatible model.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        {loading ? (
          <div className="loading-state">Loading model versions...</div>
        ) : models.length === 0 ? (
          <div className="empty-state">No model versions registered yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Dataset</th>
                  <th>Classes / Samples</th>
                  <th>Accuracy</th>
                  <th>F1-Score</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.version}</strong>
                      {m.isBaseline && (
                        <span
                          className="badge badge-info"
                          style={{ marginLeft: "8px" }}
                        >
                          BASELINE
                        </span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={m.isActive ? "ACTIVE" : "STANDBY"} />
                    </td>
                    <td>{m.datasetVersion}</td>
                    <td>
                      {m.classCount} classes · {m.sampleCount} samples
                    </td>
                    <td>{(m.accuracy * 100).toFixed(2)}%</td>
                    <td>{(m.f1Score * 100).toFixed(2)}%</td>
                    <td>{new Date(m.createdAt).toLocaleString()}</td>
                    <td>
                      {m.isActive ? (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            color: "var(--accent)",
                            fontWeight: 600,
                            fontSize: "13px",
                          }}
                        >
                          <CheckCircle2 size={15} />
                          Serving Predictions
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setActivateTarget(m)}
                        >
                          <RotateCcw size={14} />
                          Activate / Rollback
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(activateTarget)}
        title="Activate Model Version"
        message={`Switch the live prediction service to model '${activateTarget?.version}' (Accuracy: ${
          activateTarget ? (activateTarget.accuracy * 100).toFixed(2) : ""
        }%)? Python ML will validate the artifact before switching.`}
        confirmLabel="Activate Model"
        busy={activating}
        onConfirm={handleConfirmActivate}
        onCancel={() => setActivateTarget(null)}
      />
    </>
  );
}
