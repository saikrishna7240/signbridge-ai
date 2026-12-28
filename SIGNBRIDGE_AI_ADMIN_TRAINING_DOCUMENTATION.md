# SignBridge AI – Admin ML Training & Dataset Guide

## 1. End-to-End Admin Workflow

1. **Manage Gestures (`/admin/gestures`)**:
   - View existing baseline gestures (`hello`, `thank_you`, `yes`, `no`, `help`, etc.).
   - Add a new gesture class (e.g., `water`, display name `Water`).
   - Enable or disable gestures without breaking existing data.
2. **Collect Samples via Webcam (`/admin/collect`)**:
   - Select an enabled gesture class.
   - Click **Enable Webcam**.
   - Capture single samples or a burst (5, 10, 25, or 50 frames).
   - Each frame goes from React -> Express -> Python FastAPI `/internal/landmarks`.
   - Python MediaPipe detects 21 landmarks, centers on wrist (index 0), scales by max 2D XY distance, and outputs 63 features.
   - Express verifies `length === 63` and finite values, stores the vector in `ml-service/data/datasets/dataset_samples.jsonl`, and writes metadata to PostgreSQL `dataset_samples`.
3. **Validate & Curate Dataset (`/admin/dataset`)**:
   - Check sample counts per gesture and class imbalance warnings.
   - Mark noisy frames invalid or delete them permanently.
   - Training requires:
     - At least **2** enabled gestures with valid samples.
     - At least **10** valid samples per included class (required for stratified 80/20 splitting).
     - Exactly **63** numerical features per sample.
4. **Train Model in Background (`/admin/training`)**:
   - Configure Random Forest `n_estimators` (50–500, default `250`) and stratified `test_size` (default `0.20`).
   - Click **Start Training**. Express returns `202 Accepted` immediately and tracks the job asynchronously.
   - Concurrent training requests are blocked (`409 Conflict`).
   - Python loads only the validated enabled sample keys, saves an immutable CSV snapshot (`snapshot_ds-*.csv`), fits `RandomForestClassifier(..., class_weight="balanced", random_state=42)`, and evaluates on the held-out test split.
   - New model artifacts are saved as `models/model_v1.0.X.joblib` and `models/labels_v1.0.X.json`.
   - **Important**: The currently active live model is NOT overwritten automatically during training.
5. **Evaluate & Activate / Rollback (`/admin/evaluation`, `/admin/versions`)**:
   - Inspect Accuracy, Weighted Precision, Recall, F1-Score, per-class metrics, and the Confusion Matrix.
   - Click **Activate / Rollback** on any model version. Python loads and validates the `.joblib` artifact first; only after confirmation does PostgreSQL switch `isActive` atomically.

---

## 2. Handling Failure Scenarios

- **Insufficient dataset**: Express blocks training with `400 INVALID_DATASET` and explains which classes need more samples.
- **No hand visible during collection**: Python returns `422`, and no sample is saved.
- **Python ML service unavailable during training**: Training job transitions to `FAILED`, records `errorMessage` and timestamp, and preserves the active model.
- **Corrupted or missing model artifact during activation**: Python rejects activation before PostgreSQL updates `isActive`.
