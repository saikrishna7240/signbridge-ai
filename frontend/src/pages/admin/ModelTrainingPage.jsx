import { useEffect, useRef, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { apiRequest } from "../../api/client";
import StatusBadge from "../../components/StatusBadge";

export default function ModelTrainingPage() {
  const pollRef = useRef(null);

  const [summary, setSummary] = useState(null);
  const [activeJob, setActiveJob] = useState(null);
  const [nEstimators, setNEstimators] = useState(250);
  const [testSize, setTestSize] = useState(0.2);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadInitialState();
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  async function loadInitialState() {
    try {
      const [summaryRes, jobsRes] = await Promise.all([
        apiRequest("/api/admin/dataset/summary"),
        apiRequest("/api/admin/training/jobs?limit=5"),
      ]);
      setSummary(summaryRes.data);
      const latest = jobsRes.data.jobs?.[0] || null;
      setActiveJob(latest);

      if (latest && ["QUEUED", "RUNNING"].includes(latest.status)) {
        beginPolling(latest.id);
      }
    } catch (err) {
      setError(err.message || "Failed to load training workspace");
    }
  }

  function beginPolling(jobId) {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await apiRequest(`/api/admin/training/jobs/${jobId}`);
        const job = res.data.job;
        setActiveJob(job);
        if (["COMPLETED", "FAILED"].includes(job.status)) {
          clearInterval(pollRef.current);
          pollRef.current = null;
        }
      } catch {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    }, 1500);
  }

  async function handleStartTraining(e) {
    e.preventDefault();
    setError("");
    setStarting(true);
    try {
      const res = await apiRequest("/api/admin/training/start", {
        method: "POST",
        body: {
          nEstimators: Number(nEstimators),
          testSize: Number(testSize),
        },
      });
      const job = res.data.job;
      setActiveJob(job);
      beginPolling(job.id);
    } catch (err) {
      setError(err.message || "Could not start model training");
    } finally {
      setStarting(false);
    }
  }

  const isRunning = activeJob && ["QUEUED", "RUNNING"].includes(activeJob.status);
  const datasetValid = summary?.validation?.isValid;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">RANDOM FOREST PIPELINE</p>
          <h1>Model Training</h1>
          <p>
            Trigger background Random Forest training on the validated dataset without
            overwriting the currently active model.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadInitialState}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {summary && !datasetValid && (
        <div className="alert alert-error">
          <div>
            <strong>Dataset is not ready for training:</strong>{" "}
            {summary.validation.errors.join(" ")}
          </div>
        </div>
      )}

      <section className="two-col">
        <div className="card">
          <h2 style={{ fontSize: "18px", marginBottom: "14px" }}>
            Training Configuration
          </h2>
          <form style={{ display: "flex", flexDirection: "column", gap: "14px" }} onSubmit={handleStartTraining}>
            <div className="field-group">
              <label className="field-label" htmlFor="n-estimators">
                Random Forest Estimators (Trees)
              </label>
              <input
                id="n-estimators"
                type="number"
                className="input"
                min={50}
                max={500}
                step={25}
                value={nEstimators}
                disabled={isRunning}
                onChange={(e) => setNEstimators(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="test-size">
                Stratified Held-Out Test Split
              </label>
              <select
                id="test-size"
                className="select"
                value={testSize}
                disabled={isRunning}
                onChange={(e) => setTestSize(Number(e.target.value))}
              >
                <option value={0.15}>15% test / 85% train</option>
                <option value={0.2}>20% test / 80% train (Recommended)</option>
                <option value={0.25}>25% test / 75% train</option>
                <option value={0.3}>30% test / 70% train</option>
              </select>
            </div>

            <div style={{ fontSize: "13px", color: "var(--muted)" }}>
              Validated Dataset: <strong>{summary?.totalValidSamples ?? 0}</strong> samples
              across <strong>{summary?.validation?.trainableClassCount ?? 0}</strong> classes.
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={!datasetValid || starting || isRunning}
            >
              <Play size={16} />
              {starting
                ? "Submitting Job..."
                : isRunning
                ? "Training Running..."
                : "Start Training"}
            </button>
          </form>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: "18px" }}>Latest Training Job</h2>
            {activeJob && <StatusBadge status={activeJob.status} />}
          </div>

          {!activeJob ? (
            <div className="empty-state">
              No training jobs triggered from the dashboard yet.
            </div>
          ) : (
            <>
              <div style={{ fontSize: "13px", color: "var(--muted)", display: "grid", gap: "6px" }}>
                <div>Dataset Snapshot: <strong>{activeJob.datasetVersion}</strong></div>
                <div>
                  Samples: <strong>{activeJob.totalSamples}</strong> across{" "}
                  <strong>{activeJob.gestureCount}</strong> classes
                </div>
                <div>Started: {new Date(activeJob.startedAt).toLocaleString()}</div>
                <div>
                  Completed:{" "}
                  {activeJob.completedAt
                    ? new Date(activeJob.completedAt).toLocaleString()
                    : "In progress..."}
                </div>
              </div>

              {activeJob.errorMessage && (
                <div className="alert alert-error">{activeJob.errorMessage}</div>
              )}

              {activeJob.modelVersion && (
                <div className="alert alert-success">
                  <div>
                    Trained <strong>{activeJob.modelVersion.version}</strong> — Accuracy:{" "}
                    <strong>{(activeJob.modelVersion.accuracy * 100).toFixed(2)}%</strong>, F1:{" "}
                    <strong>{(activeJob.modelVersion.f1Score * 100).toFixed(2)}%</strong>.
                    Activate it in Model Versions when ready.
                  </div>
                </div>
              )}

              {activeJob.logs && (
                <div>
                  <p className="eyebrow" style={{ marginBottom: "6px" }}>
                    TRAINING LOGS
                  </p>
                  <div className="log-box">{activeJob.logs}</div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
