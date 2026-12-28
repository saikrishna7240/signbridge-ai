import { useEffect, useState } from "react";
import { Edit2, Plus, Power, Trash2 } from "lucide-react";
import { apiRequest } from "../../api/client";
import ConfirmDialog from "../../components/ConfirmDialog";
import StatusBadge from "../../components/StatusBadge";

export default function GesturesPage() {
  const [gestures, setGestures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [label, setLabel] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const [editing, setEditing] = useState(null);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadGestures();
  }, []);

  async function loadGestures() {
    setLoading(true);
    try {
      const res = await apiRequest("/api/admin/gestures");
      setGestures(res.data.gestures || []);
    } catch (err) {
      setError(err.message || "Failed to load gestures");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setCreating(true);
    try {
      await apiRequest("/api/admin/gestures", {
        method: "POST",
        body: { label, displayName, description },
      });
      setLabel("");
      setDisplayName("");
      setDescription("");
      setSuccess("Gesture class added successfully.");
      loadGestures();
    } catch (err) {
      setError(err.message || "Failed to create gesture");
    } finally {
      setCreating(false);
    }
  }

  async function toggleEnabled(gesture) {
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/api/admin/gestures/${gesture.id}`, {
        method: "PATCH",
        body: { isEnabled: !gesture.isEnabled },
      });
      setSuccess(
        `Gesture '${gesture.displayName}' ${!gesture.isEnabled ? "enabled" : "disabled"}.`
      );
      loadGestures();
    } catch (err) {
      setError(err.message || "Failed to update gesture status");
    }
  }

  function startEdit(gesture) {
    setEditing(gesture);
    setEditDisplayName(gesture.displayName);
    setEditDescription(gesture.description || "");
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editing) return;
    setError("");
    setSuccess("");
    setSavingEdit(true);
    try {
      await apiRequest(`/api/admin/gestures/${editing.id}`, {
        method: "PATCH",
        body: {
          displayName: editDisplayName,
          description: editDescription,
        },
      });
      setEditing(null);
      setSuccess("Gesture details updated.");
      loadGestures();
    } catch (err) {
      setError(err.message || "Failed to update gesture");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setError("");
    setSuccess("");
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/gestures/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setSuccess(`Deleted gesture '${deleteTarget.label}'.`);
      setDeleteTarget(null);
      loadGestures();
    } catch (err) {
      setError(err.message || "Could not delete gesture");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">VOCABULARY</p>
          <h1>Gesture Management</h1>
          <p>
            Manage sign classes. Existing core and active-model gestures are protected
            from unsafe deletion.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        <h2 style={{ fontSize: "18px", marginBottom: "14px" }}>Add Gesture Class</h2>
        <form className="form-grid" onSubmit={handleCreate}>
          <div className="field-group">
            <label className="field-label" htmlFor="g-label">
              Class Label (ID)
            </label>
            <input
              id="g-label"
              className="input"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. water or good_afternoon"
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="g-name">
              Display Name
            </label>
            <input
              id="g-name"
              className="input"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Water"
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="g-desc">
              Description (Optional)
            </label>
            <input
              id="g-desc"
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief gesture instructions"
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={creating}>
            <Plus size={16} />
            {creating ? "Adding..." : "Add Gesture"}
          </button>
        </form>
      </section>

      {editing && (
        <section className="card">
          <h2 style={{ fontSize: "18px", marginBottom: "14px" }}>
            Edit Gesture: {editing.label}
          </h2>
          <form className="form-grid" onSubmit={handleSaveEdit}>
            <div className="field-group">
              <label className="field-label">Display Name</label>
              <input
                className="input"
                required
                value={editDisplayName}
                onChange={(e) => setEditDisplayName(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Description</label>
              <input
                className="input"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>
            <div className="action-row">
              <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="card">
        {loading ? (
          <div className="loading-state">Loading gestures...</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Display Name</th>
                  <th>Valid Samples</th>
                  <th>Status</th>
                  <th>Protection</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {gestures.map((g) => (
                  <tr key={g.id}>
                    <td style={{ fontWeight: 700 }}>{g.label}</td>
                    <td>
                      <div>{g.displayName}</div>
                      {g.description && (
                        <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                          {g.description}
                        </div>
                      )}
                    </td>
                    <td>{g.validSamples}</td>
                    <td>
                      <StatusBadge status={g.isEnabled ? "ENABLED" : "DISABLED"} />
                    </td>
                    <td>
                      {g.isCore ? (
                        <span className="badge badge-info">CORE</span>
                      ) : (
                        <span className="badge badge-neutral">CUSTOM</span>
                      )}
                    </td>
                    <td>
                      <div className="action-row">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => startEdit(g)}
                        >
                          <Edit2 size={14} />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => toggleEnabled(g)}
                        >
                          <Power size={14} />
                          {g.isEnabled ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setDeleteTarget(g)}
                          disabled={g.isCore}
                          title={
                            g.isCore
                              ? "Core gestures cannot be deleted"
                              : "Delete gesture"
                          }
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
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Gesture Class"
        message={`Are you sure you want to delete gesture '${deleteTarget?.label}'? Deletion is only permitted if it is not used by the active model and has 0 samples.`}
        confirmLabel="Delete Gesture"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
