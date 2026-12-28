import { useEffect, useState } from "react";
import { apiRequest } from "../../api/client";
import StatusBadge from "../../components/StatusBadge";

export default function TrainingHistoryPage() {
  const [jobs, setJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadJobs();
  }, []);

  async function loadJobs() {
    setLoading(true);
    try {
      const res = await apiRequest("/api/admin/training/jobs?limit=50");
      setJobs(res.data.jobs || []);
    } catch (err) {
      setError(err.message || "Failed to load training history");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">AUDIT LOG</p>
          <h1>Training History</h1>
          <p>Complete history of background Random Forest training runs and outcomes.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadJobs}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <section className="card">
        {loading ? (
          <div className="loading-state">Loading training jobs...</div>
        ) : jobs.length === 0 ? (
          <div className="empty-state">
            No training runs recorded yet. Visit Model Training to start a job.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Dataset Snapshot</th>
                  <th>Size / Classes</th>
                  <th>Output Model</th>
                  <th>Triggered By</th>
                  <th>Started</th>
                  <th>Completed</th>
                  <th>Logs</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <StatusBadge status={job.status} />
                    </td>
                    <td>{job.datasetVersion}</td>
                    <td>
                      {job.totalSamples} / {job.gestureCount}
                    </td>
                    <td>
                      {job.modelVersion
                        ? `${job.modelVersion.version} (${(
                            job.modelVersion.accuracy * 100
                          ).toFixed(1)}%)`
                        : job.errorMessage
                        ? "Failed"
                        : "—"}
                    </td>
                    <td>{job.triggeredBy?.name || "System"}</td>
                    <td>{new Date(job.startedAt).toLocaleString()}</td>
                    <td>
                      {job.completedAt
                        ? new Date(job.completedAt).toLocaleString()
                        : "Running"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          setSelectedJob(selectedJob?.id === job.id ? null : job)
                        }
                      >
                        {selectedJob?.id === job.id ? "Hide" : "Inspect"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedJob && (
        <section className="card" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <h2 style={{ fontSize: "18px" }}>
            Job Details — {selectedJob.datasetVersion}
          </h2>
          {selectedJob.errorMessage && (
            <div className="alert alert-error">{selectedJob.errorMessage}</div>
          )}
          <div style={{ fontSize: "13px", color: "var(--muted)" }}>
            Parameters: <code>{JSON.stringify(selectedJob.parameters)}</code>
          </div>
          {selectedJob.logs && <div className="log-box">{selectedJob.logs}</div>}
        </section>
      )}
    </>
  );
}
