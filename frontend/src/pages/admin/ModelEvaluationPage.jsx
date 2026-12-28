import { useEffect, useState } from "react";
import { apiRequest } from "../../api/client";
import StatusBadge from "../../components/StatusBadge";

export default function ModelEvaluationPage() {
  const [models, setModels] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadModels();
  }, []);

  async function loadModels() {
    setLoading(true);
    try {
      const res = await apiRequest("/api/admin/models");
      const list = res.data.models || [];
      setModels(list);
      const active = list.find((m) => m.isActive) || list[0];
      if (active) setSelectedId(active.id);
    } catch (err) {
      setError(err.message || "Failed to load model evaluations");
    } finally {
      setLoading(false);
    }
  }

  const selected = models.find((m) => m.id === selectedId) || null;
  const cmLabels = selected?.confusionMatrix?.labels || [];
  const cmMatrix = selected?.confusionMatrix?.matrix || [];
  const report = selected?.classificationReport || {};

  const maxCell = Math.max(
    1,
    ...cmMatrix.flatMap((row) => (Array.isArray(row) ? row : []))
  );

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">EVALUATION METRICS</p>
          <h1>Model Evaluation</h1>
          <p>
            Inspect held-out test accuracy, weighted precision/recall/F1, per-class
            performance, and the confusion matrix.
          </p>
        </div>

        {models.length > 0 && (
          <select
            className="select"
            style={{ width: "auto", minWidth: "220px" }}
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.version} {m.isActive ? "(Active)" : ""} — {(m.accuracy * 100).toFixed(2)}%
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading-state">Loading evaluation reports...</div>
      ) : !selected ? (
        <div className="card empty-state">No trained models available to evaluate.</div>
      ) : (
        <>
          <section className="stats-grid">
            <div className="stat-card">
              <div className="stat-card-head">
                <span>Version</span>
                <StatusBadge status={selected.isActive ? "ACTIVE" : "SAVED"} />
              </div>
              <div className="stat-value">{selected.version}</div>
              <div className="stat-hint">Dataset: {selected.datasetVersion}</div>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">Test Accuracy</span>
              <div className="stat-value">{(selected.accuracy * 100).toFixed(2)}%</div>
              <div className="stat-hint">{selected.classCount} gesture classes</div>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">Weighted Precision</span>
              <div className="stat-value">{(selected.precision * 100).toFixed(2)}%</div>
              <div className="stat-hint">{selected.sampleCount} dataset samples</div>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">Weighted Recall</span>
              <div className="stat-value">{(selected.recall * 100).toFixed(2)}%</div>
              <div className="stat-hint">Held-out stratified test split</div>
            </div>
            <div className="stat-card">
              <span className="stat-card-head">Weighted F1-Score</span>
              <div className="stat-value">{(selected.f1Score * 100).toFixed(2)}%</div>
              <div className="stat-hint">
                Trained {new Date(selected.createdAt).toLocaleDateString()}
              </div>
            </div>
          </section>

          <section className="card">
            <h2 style={{ fontSize: "18px", marginBottom: "14px" }}>
              Per-Class Classification Report
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Gesture Class</th>
                    <th>Precision</th>
                    <th>Recall</th>
                    <th>F1-Score</th>
                    <th>Test Support</th>
                  </tr>
                </thead>
                <tbody>
                  {(selected.labels || []).map((label) => {
                    const row = report[label];
                    if (!row) return null;
                    return (
                      <tr key={label}>
                        <td style={{ fontWeight: 700 }}>{label}</td>
                        <td>{(row.precision * 100).toFixed(1)}%</td>
                        <td>{(row.recall * 100).toFixed(1)}%</td>
                        <td>{(row["f1-score"] * 100).toFixed(1)}%</td>
                        <td>{row.support}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <h2 style={{ fontSize: "18px", marginBottom: "6px" }}>
              Confusion Matrix (Actual Rows × Predicted Columns)
            </h2>
            <p style={{ fontSize: "13px", color: "var(--muted)", marginBottom: "14px" }}>
              Diagonal entries indicate correct classifications on the held-out test set.
            </p>
            <div className="matrix-wrap">
              <table className="matrix-table">
                <thead>
                  <tr>
                    <th>Actual \ Pred</th>
                    {cmLabels.map((lbl) => (
                      <th key={lbl}>{lbl}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cmMatrix.map((row, rIdx) => (
                    <tr key={cmLabels[rIdx] || rIdx}>
                      <td className="matrix-row-label">{cmLabels[rIdx]}</td>
                      {row.map((val, cIdx) => {
                        const isDiag = rIdx === cIdx;
                        const intensity = val / maxCell;
                        const bg = isDiag
                          ? `rgba(49, 92, 66, ${0.12 + intensity * 0.45})`
                          : val > 0
                          ? `rgba(166, 58, 43, ${0.12 + intensity * 0.35})`
                          : "transparent";
                        return (
                          <td
                            key={cIdx}
                            style={{
                              backgroundColor: bg,
                              fontWeight: isDiag || val > 0 ? 700 : 400,
                            }}
                          >
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
