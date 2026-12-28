import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Trash2 } from "lucide-react";
import { apiRequest } from "../../api/client";
import ConfirmDialog from "../../components/ConfirmDialog";
import StatusBadge from "../../components/StatusBadge";

export default function DatasetManagementPage() {
  const [summary, setSummary] = useState(null);
  const [samplesData, setSamplesData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [filterGestureId, setFilterGestureId] = useState("");
  const [filterValid, setFilterValid] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadSummary();
  }, []);

  useEffect(() => {
    loadSamples();
  }, [filterGestureId, filterValid, page]);

  async function loadSummary() {
    try {
      const res = await apiRequest("/api/admin/dataset/summary");
      setSummary(res.data);
    } catch (err) {
      setError(err.message || "Failed to load dataset summary");
    }
  }

  async function loadSamples() {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (filterGestureId) params.set("gestureId", filterGestureId);
      if (filterValid) params.set("isValid", filterValid);
      const res = await apiRequest(`/api/admin/dataset/samples?${params.toString()}`);
      setSamplesData(res.data);
    } catch (err) {
      setError(err.message || "Failed to load dataset samples");
    } finally {
      setLoading(false);
    }
  }

  async function toggleSampleValid(sample) {
    try {
      await apiRequest(`/api/admin/dataset/samples/${sample.id}`, {
        method: "PATCH",
        body: { isValid: !sample.isValid },
      });
      loadSummary();
      loadSamples();
    } catch (err) {
      setError(err.message || "Failed to update sample validity");
    }
  }

  async function confirmDeleteSample() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/dataset/samples/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      loadSummary();
      loadSamples();
    } catch (err) {
      setError(err.message || "Failed to delete sample");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const validation = summary?.validation;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">DATA QUALITY</p>
          <h1>Dataset Management</h1>
          <p>
            Inspect sample counts per gesture, detect class imbalance, validate dataset
            readiness, and remove invalid samples.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {validation && (
        <section className={`alert ${validation.isValid ? "alert-success" : "alert-error"}`}>
          {validation.isValid ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <div>
            <strong>
              {validation.isValid
                ? "Dataset is valid and ready for training"
                : "Dataset validation failed — training is blocked"}
            </strong>
            <div style={{ marginTop: "4px", fontSize: "13px" }}>
              {validation.totalValidSamples} valid samples across{" "}
              {validation.trainableClassCount} trainable gesture classes (63 features each).
            </div>
            {validation.errors.map((e, i) => (
              <div key={i} style={{ marginTop: "4px", fontSize: "13px" }}>
                • {e}
              </div>
            ))}
          </div>
        </section>
      )}

      {validation?.warnings?.length > 0 && (
        <section className="alert alert-warn">
          <AlertTriangle size={18} />
          <div>
            <strong>Dataset Warnings</strong>
            {validation.warnings.map((w, i) => (
              <div key={i} style={{ marginTop: "4px", fontSize: "13px" }}>
                • {w}
              </div>
            ))}
          </div>
        </section>
      )}

      {summary && (
        <section className="card">
          <h2 style={{ fontSize: "18px", marginBottom: "12px" }}>
            Class Distribution Summary ({summary.totalSamples} total samples)
          </h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Gesture</th>
                  <th>Label</th>
                  <th>Status</th>
                  <th>Valid Samples</th>
                  <th>Invalid Samples</th>
                </tr>
              </thead>
              <tbody>
                {summary.gestures.map((g) => (
                  <tr key={g.id}>
                    <td style={{ fontWeight: 600 }}>{g.displayName}</td>
                    <td>{g.label}</td>
                    <td>
                      <StatusBadge status={g.isEnabled ? "ENABLED" : "DISABLED"} />
                    </td>
                    <td>{g.validSamples}</td>
                    <td>{g.invalidSamples}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card">
        <div className="page-header" style={{ marginBottom: "14px" }}>
          <h2 style={{ fontSize: "18px" }}>Sample Metadata Explorer</h2>
          <div className="action-row">
            <select
              className="select"
              style={{ width: "auto" }}
              value={filterGestureId}
              onChange={(e) => {
                setPage(1);
                setFilterGestureId(e.target.value);
              }}
            >
              <option value="">All gestures</option>
              {(summary?.gestures || []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.displayName}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: "auto" }}
              value={filterValid}
              onChange={(e) => {
                setPage(1);
                setFilterValid(e.target.value);
              }}
            >
              <option value="">All states</option>
              <option value="true">Valid only</option>
              <option value="false">Invalid only</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="loading-state">Loading sample metadata...</div>
        ) : samplesData.items.length === 0 ? (
          <div className="empty-state">No samples match the current filter.</div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Sample Key</th>
                    <th>Gesture</th>
                    <th>Source</th>
                    <th>Features</th>
                    <th>Validity</th>
                    <th>Collected</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {samplesData.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontFamily: "monospace", fontSize: "12px" }}>
                        {item.sampleKey}
                      </td>
                      <td>{item.gesture?.displayName}</td>
                      <td>{item.source}</td>
                      <td>{item.featureCount}</td>
                      <td>
                        <StatusBadge status={item.isValid ? "VALID" : "INVALID"} />
                      </td>
                      <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                      <td>
                        <div className="action-row">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => toggleSampleValid(item)}
                          >
                            {item.isValid ? "Mark Invalid" : "Mark Valid"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pagination-bar">
              <span>
                Page {samplesData.pagination.page} of {samplesData.pagination.totalPages} (
                {samplesData.pagination.total} samples)
              </span>
              <div className="action-row">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page >= samplesData.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Dataset Sample"
        message={`Delete sample '${deleteTarget?.sampleKey}' from PostgreSQL and persistent feature storage?`}
        confirmLabel="Delete Sample"
        danger
        busy={deleting}
        onConfirm={confirmDeleteSample}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
