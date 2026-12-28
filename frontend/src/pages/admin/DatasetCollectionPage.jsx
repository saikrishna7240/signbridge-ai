import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, CircleDot, Trash2 } from "lucide-react";
import { apiRequest } from "../../api/client";

export default function DatasetCollectionPage() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const burstTimerRef = useRef(null);

  const [gestures, setGestures] = useState([]);
  const [selectedGestureId, setSelectedGestureId] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [burstActive, setBurstActive] = useState(false);
  const [burstTarget, setBurstTarget] = useState(10);
  const [burstCount, setBurstCount] = useState(0);
  const [recentSamples, setRecentSamples] = useState([]);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    loadGestures();
    return () => stopCamera();
  }, []);

  async function loadGestures() {
    try {
      const res = await apiRequest("/api/admin/gestures?includeDisabled=false");
      const list = (res.data.gestures || []).filter((g) => g.isEnabled);
      setGestures(list);
      if (list.length > 0 && !selectedGestureId) {
        setSelectedGestureId(list[0].id);
      }
    } catch (err) {
      setError(err.message || "Failed to load enabled gestures");
    }
  }

  async function startCamera() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraOn(true);
    } catch {
      setError("Could not access webcam. Check browser camera permissions.");
    }
  }

  function stopCamera() {
    if (burstTimerRef.current) {
      clearInterval(burstTimerRef.current);
      burstTimerRef.current = null;
    }
    setBurstActive(false);

    const stream = videoRef.current?.srcObject;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  }

  async function captureSingleSample() {
    if (!selectedGestureId || !videoRef.current || videoRef.current.readyState < 2) {
      return false;
    }

    setCapturing(true);
    setError("");
    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85)
      );

      const form = new FormData();
      form.append("file", blob, "sample.jpg");
      form.append("gestureId", selectedGestureId);

      const res = await apiRequest("/api/admin/dataset/samples/collect", {
        method: "POST",
        body: form,
        isFormData: true,
      });

      const { sample, gestureValidCount, featureCount } = res.data;
      setStatusMsg(
        `Saved 63-feature sample for '${sample.gesture.displayName}' (valid total: ${gestureValidCount}).`
      );
      setRecentSamples((prev) => [
        { ...sample, featureCount },
        ...prev.slice(0, 19),
      ]);
      setGestures((prev) =>
        prev.map((g) =>
          g.id === selectedGestureId ? { ...g, validSamples: gestureValidCount } : g
        )
      );
      return true;
    } catch (err) {
      setError(err.message || "Sample capture failed");
      return false;
    } finally {
      setCapturing(false);
    }
  }

  function startBurstCapture() {
    if (burstActive || !cameraOn || !selectedGestureId) return;
    setBurstActive(true);
    setBurstCount(0);
    setError("");

    let completed = 0;
    let inFlight = false;

    burstTimerRef.current = setInterval(async () => {
      if (inFlight) return;
      if (completed >= burstTarget) {
        clearInterval(burstTimerRef.current);
        burstTimerRef.current = null;
        setBurstActive(false);
        return;
      }

      inFlight = true;
      const ok = await captureSingleSample();
      inFlight = false;
      if (ok) {
        completed += 1;
        setBurstCount(completed);
      }
      if (completed >= burstTarget) {
        clearInterval(burstTimerRef.current);
        burstTimerRef.current = null;
        setBurstActive(false);
      }
    }, 450);
  }

  function stopBurstCapture() {
    if (burstTimerRef.current) {
      clearInterval(burstTimerRef.current);
      burstTimerRef.current = null;
    }
    setBurstActive(false);
  }

  async function deleteCapturedSample(sampleId) {
    try {
      await apiRequest(`/api/admin/dataset/samples/${sampleId}`, {
        method: "DELETE",
      });
      setRecentSamples((prev) => prev.filter((s) => s.id !== sampleId));
      loadGestures();
    } catch (err) {
      setError(err.message || "Failed to delete sample");
    }
  }

  const selectedGesture = gestures.find((g) => g.id === selectedGestureId);

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">WEBCAM DATA PIPELINE</p>
          <h1>Dynamic Dataset Collection</h1>
          <p>
            Captures frames via MediaPipe 21-landmark extraction and stores validated
            63-feature samples compatible with the Random Forest model.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      <section className="collection-grid">
        <div className="card camera-panel">
          <div className="form-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="collect-gesture">
                Target Gesture Class
              </label>
              <select
                id="collect-gesture"
                className="select"
                value={selectedGestureId}
                disabled={burstActive}
                onChange={(e) => setSelectedGestureId(e.target.value)}
              >
                {gestures.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.displayName} ({g.label}) — {g.validSamples} samples
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="burst-count">
                Burst Sample Target
              </label>
              <select
                id="burst-count"
                className="select"
                value={burstTarget}
                disabled={burstActive}
                onChange={(e) => setBurstTarget(Number(e.target.value))}
              >
                <option value={5}>5 samples</option>
                <option value={10}>10 samples</option>
                <option value={25}>25 samples</option>
                <option value={50}>50 samples</option>
              </select>
            </div>
          </div>

          <div className="video-stage">
            <video ref={videoRef} muted playsInline />
            {!cameraOn && (
              <div className="video-overlay">
                <Camera size={36} />
                <strong>Collection camera ready</strong>
                <span>Enable webcam to capture labeled hand landmarks.</span>
              </div>
            )}
          </div>
          <canvas ref={canvasRef} className="hidden-canvas" />

          <div className="camera-controls">
            {!cameraOn ? (
              <button type="button" className="btn btn-primary" onClick={startCamera}>
                <Camera size={16} />
                Enable Webcam
              </button>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={stopCamera}>
                <CameraOff size={16} />
                Stop Webcam
              </button>
            )}

            <button
              type="button"
              className="btn btn-secondary"
              disabled={!cameraOn || capturing || burstActive || !selectedGestureId}
              onClick={captureSingleSample}
            >
              <CircleDot size={16} />
              {capturing ? "Extracting..." : "Capture 1 Sample"}
            </button>

            {!burstActive ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!cameraOn || !selectedGestureId}
                onClick={startBurstCapture}
              >
                Capture Burst ({burstTarget})
              </button>
            ) : (
              <button type="button" className="btn btn-danger" onClick={stopBurstCapture}>
                Stop Burst ({burstCount}/{burstTarget})
              </button>
            )}
          </div>
        </div>

        <aside className="card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <p className="eyebrow">SELECTED CLASS</p>
            <h2 style={{ fontSize: "20px", marginTop: "4px" }}>
              {selectedGesture ? selectedGesture.displayName : "None"}
            </h2>
            <p style={{ color: "var(--muted)", fontSize: "13px", marginTop: "4px" }}>
              Current valid samples:{" "}
              <strong>{selectedGesture?.validSamples ?? 0}</strong>
            </p>
          </div>

          <div>
            <p className="eyebrow" style={{ marginBottom: "8px" }}>
              RECENTLY CAPTURED ({recentSamples.length})
            </p>
            {recentSamples.length === 0 ? (
              <div className="empty-state" style={{ padding: "20px 8px" }}>
                Captured samples from this session appear here for quick review.
              </div>
            ) : (
              <div className="capture-log">
                {recentSamples.map((s) => (
                  <div key={s.id} className="capture-item">
                    <div>
                      <strong>{s.gesture.displayName}</strong>
                      <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                        {s.featureCount} features · scale {s.scaleNorm ?? "—"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => deleteCapturedSample(s.id)}
                      title="Delete invalid sample"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </section>
    </>
  );
}
