# SignBridge AI – System Architecture

## 1. High-Level Architecture

SignBridge AI separates **application orchestration & persistence** (Node.js + Express + PostgreSQL) from **computer vision & machine learning** (Python + FastAPI + MediaPipe + scikit-learn):

```text
[React + Vite Frontend]
   |  HTTPS (JSON + multipart/form-data + JWT Bearer)
   v
[Node.js + Express Backend]  <--->  [PostgreSQL via Prisma ORM]
   |  Internal HTTP + X-Service-Key
   v
[Python FastAPI ML Microservice]  <--->  [Persistent Storage: .joblib, labels, JSONL/CSV]
```

### Responsibilities by Layer
1. **React Frontend**:
   - Captures webcam frames (`640×480` JPEG) via `getUserMedia` + `<canvas>`.
   - Authenticates administrators via JWT stored on the client (`/admin/login`).
   - Allows public users to run real-time recognition, Web Speech API TTS, and session history without logging in, alongside a 10-page Admin Dashboard.
2. **Express Backend (`backend/`)**:
   - Owns user accounts, roles (`USER`, `ADMIN`), JWT signing/verification, bcrypt password hashing.
   - Validates requests with Zod, enforces RBAC, handles file uploads via Multer, and applies rate limiting + Helmet + CORS.
   - Stores gesture definitions, dataset sample metadata, training job logs, model version records, and recognition history in PostgreSQL.
   - Orchestrates background model training jobs and safe model activation/rollback with Python ML.
3. **Python ML Microservice (`ml-service/`)**:
   - Internal-only service authenticated with `X-Service-Key` (`hmac.compare_digest`).
   - Loads a singleton `mediapipe.tasks.python.vision.HandLandmarker` (`hand_landmarker.task`).
   - Normalizes 21 landmarks `(x, y, z)` into the canonical 63-feature vector.
   - Manages persistent feature storage (`dataset_samples.jsonl` and immutable `snapshot_*.csv` files) and versioned `.joblib` artifacts.
   - Runs stratified `RandomForestClassifier` training in a background worker thread and hot-swaps active models safely.

---

## 2. Database Schema (`backend/prisma/schema.prisma`)

- `users`: `id`, `name`, `email`, `password_hash`, `role` (`USER` | `ADMIN`), `is_active`, timestamps.
- `gestures`: `id`, `label` (unique ML class key), `display_name`, `description`, `is_enabled`, `is_core`, timestamps.
- `dataset_samples`: `id`, `sample_key` (unique link to persistent vector store), `gesture_id`, `source` (`SEED_CSV` | `ADMIN_WEBCAM`), `feature_count` (`63`), `scale_norm`, `is_valid`, `notes`, `collected_by_id`, `created_at`.
- `training_jobs`: `id`, `status` (`QUEUED` | `RUNNING` | `COMPLETED` | `FAILED`), `triggered_by_id`, `dataset_version`, `total_samples`, `gesture_count`, `class_distribution`, `parameters`, `logs`, `error_message`, `started_at`, `completed_at`.
- `model_versions`: `id`, `version`, `artifact_path`, `labels_path`, `labels`, `dataset_version`, `sample_count`, `class_count`, `accuracy`, `precision`, `recall`, `f1_score`, `classification_report`, `confusion_matrix`, `is_active`, `is_baseline`, `training_job_id`, `activated_by_id`, `activated_at`, `created_at`.
- `recognition_history`: `id`, `user_id`, `gesture_id`, `sign`, `confidence`, `model_version`, `created_at`.

---

## 3. ML Feature Compatibility Specification

Every sample collected, stored, trained, or predicted MUST preserve:
1. OpenCV `BGR -> RGB` conversion.
2. MediaPipe `HandLandmarker` (`num_hands=1`, confidence thresholds `0.5`).
3. Landmark order `0..20` (`[x, y, z]`).
4. Wrist-relative translation: `points = points - points[0]`.
5. 2D XY scale normalization: `scale = max(norm(points[:, :2]))`; if `scale > 1e-6`, `points = points / scale`.
6. Row-major flattening to **63 finite floats** (`f0..f62`).
