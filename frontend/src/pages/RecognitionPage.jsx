import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Sparkles, Trash2, Volume2 } from "lucide-react";
import { apiRequest } from "../api/client";
import UserLayout from "../components/UserLayout";
import ConfirmDialog from "../components/ConfirmDialog";

export default function RecognitionPage() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const timerRef = useRef(null);
  const cameraActiveRef = useRef(false);
  const busyRef = useRef(false);
  const autoSpeakRef = useRef(false);
  const lastSpokenSignRef = useRef("");

  const [cameraOn, setCameraOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [history, setHistory] = useState([]);
  const [availableSigns, setAvailableSigns] = useState([]);
  const [modelVersion, setModelVersion] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    loadSigns();
    loadHistory();
    return () => stopCamera();
  }, []);

  async function loadSigns() {
    try {
      const data = await apiRequest("/api/signs", { token: null });
      setAvailableSigns(data.signs || []);
      setModelVersion(data.modelVersion || null);
    } catch {
      // Non-fatal if backend is still starting
    }
  }

  async function loadHistory() {
    try {
      const data = await apiRequest("/api/history?limit=15");
      setHistory(data.items || []);
    } catch {
      // Ignore transient errors
    }
  }

  async function startCamera() {
    setError("");
    setHint("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      cameraActiveRef.current = true;
      setCameraOn(true);
      scheduleNextFrame(150);
    } catch {
      setError("Camera permission was denied or no webcam was found.");
    }
  }

  function stopCamera() {
    cameraActiveRef.current = false;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const stream = videoRef.current?.srcObject;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }

  function scheduleNextFrame(delayMs = 900) {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      if (!cameraActiveRef.current) return;
      await predictCurrentFrame();
      if (cameraActiveRef.current) {
        scheduleNextFrame(900);
      }
    }, delayMs);
  }

  async function predictCurrentFrame() {
    if (busyRef.current || !videoRef.current || videoRef.current.readyState < 2) {
      return;
    }

    busyRef.current = true;
    setBusy(true);

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;

      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.82)
      );

      if (!blob) return;

      const form = new FormData();
      form.append("file", blob, "frame.jpg");

      const data = await apiRequest("/api/predict", {
        method: "POST",
        body: form,
        isFormData: true,
      });

      setError("");
      setHint("");
      setPrediction(data);
      loadHistory();

      if (autoSpeakRef.current && data.sign && data.sign !== lastSpokenSignRef.current) {
        lastSpokenSignRef.current = data.sign;
        speakSign(data.sign);
      }
    } catch (err) {
      if (err.status === 422) {
        setHint("No hand detected in frame. Keep one hand clearly visible.");
      } else {
        setError(err.message || "Prediction request failed.");
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function speakSign(signText = prediction?.sign) {
    if (!signText || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume();
    const utterance = new SpeechSynthesisUtterance(
      signText.replaceAll("_", " ").toLowerCase()
    );
    utterance.rate = 0.92;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  function handleAutoSpeakChange(checked) {
    setAutoSpeak(checked);
    autoSpeakRef.current = checked;
    lastSpokenSignRef.current = "";

    if (checked && "speechSynthesis" in window) {
      window.speechSynthesis.resume();
      if (prediction?.sign) {
        lastSpokenSignRef.current = prediction.sign;
        speakSign(prediction.sign);
      }
    }
  }

  async function handleClearHistory() {
    setClearing(true);
    try {
      await apiRequest("/api/history", { method: "DELETE" });
      setHistory([]);
      setConfirmClearOpen(false);
    } catch (err) {
      setError(err.message || "Could not clear recognition history.");
    } finally {
      setClearing(false);
    }
  }

  return (
    <UserLayout>
      <section className="hero-banner">
        <div>
          <p className="eyebrow">SIGNBRIDGE AI</p>
          <h1>
            Turn signs into <em>communication.</em>
          </h1>
          <p className="hero-sub">
            Real-time isolated sign language recognition powered by MediaPipe hand
            landmarks, Random Forest classification, and browser speech synthesis.
          </p>
        </div>
        <div className="badge badge-success">
          {modelVersion ? `Active Model: ${modelVersion}` : "MediaPipe + Random Forest"}
        </div>
      </section>

      <section className="workspace-grid">
        <div className="card camera-panel">
          <div className="panel-head">
            <div>
              <h2>Recognition Camera</h2>
              <p>Position one hand clearly inside the frame.</p>
            </div>
            <span className={`badge ${cameraOn ? "badge-success" : "badge-neutral"}`}>
              {cameraOn ? "Camera Active" : "Camera Off"}
            </span>
          </div>

          <div className="video-stage">
            <video ref={videoRef} muted playsInline />
            {!cameraOn && (
              <div className="video-overlay">
                <Camera size={38} />
                <strong>Camera is ready</strong>
                <span>Click Start Camera to begin live sign recognition.</span>
              </div>
            )}
          </div>

          <canvas ref={canvasRef} className="hidden-canvas" />

          <div className="camera-controls">
            {!cameraOn ? (
              <button type="button" className="btn btn-primary" onClick={startCamera}>
                <Camera size={17} />
                Start Camera
              </button>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={stopCamera}>
                <CameraOff size={17} />
                Stop Camera
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary"
              onClick={predictCurrentFrame}
              disabled={!cameraOn || busy}
            >
              <Sparkles size={17} />
              {busy ? "Analyzing..." : "Analyze Now"}
            </button>
          </div>

          {hint && <div className="alert alert-info">{hint}</div>}
          {error && <div className="alert alert-error">{error}</div>}
        </div>

        <aside className="card result-panel">
          <div>
            <p className="eyebrow">LIVE PREDICTION</p>
            <div className="predicted-sign">
              {prediction ? prediction.sign.replaceAll("_", " ") : "—"}
            </div>
          </div>

          <div className="confidence-block">
            <div className="confidence-meta">
              <span>Confidence</span>
              <strong>
                {prediction ? `${Math.round(prediction.confidence * 100)}%` : "—"}
              </strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${prediction ? Math.round(prediction.confidence * 100) : 0}%`,
                }}
              />
            </div>
          </div>

          <div className="speech-controls">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => speakSign()}
              disabled={!prediction}
            >
              <Volume2 size={17} />
              {speaking ? "Speaking..." : "Speak Sign"}
            </button>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={autoSpeak}
                onChange={(e) => handleAutoSpeakChange(e.target.checked)}
              />
              Auto-speak when recognized sign changes
            </label>
          </div>

          {availableSigns.length > 0 && (
            <div>
              <p className="eyebrow" style={{ marginBottom: "8px" }}>
                ACTIVE VOCABULARY ({availableSigns.length})
              </p>
              <div className="signs-chips" style={{ borderTop: 0, paddingTop: 0 }}>
                {availableSigns.map((sign) => (
                  <span key={sign} className="sign-chip">
                    {sign.replaceAll("_", " ")}
                  </span>
                ))}
              </div>
            </div>
          )}
        </aside>
      </section>

      <section className="card history-panel">
        <div className="panel-head" style={{ marginBottom: "12px" }}>
          <div>
            <p className="eyebrow">SESSION LOG</p>
            <h2>Recognition History</h2>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 size={15} />
              Clear History
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="empty-state">
            No recognized signs recorded yet. Start the camera to begin.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Recognized Sign</th>
                  <th>Confidence</th>
                  <th>Model</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 700, textTransform: "uppercase" }}>
                      {item.sign.replaceAll("_", " ")}
                    </td>
                    <td>{Math.round(item.confidence * 100)}%</td>
                    <td>{item.modelVersion || "—"}</td>
                    <td>{new Date(item.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear Recognition History"
        message="This will permanently remove the saved recognition history entries."
        confirmLabel="Clear History"
        danger
        busy={clearing}
        onConfirm={handleClearHistory}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </UserLayout>
  );
}
