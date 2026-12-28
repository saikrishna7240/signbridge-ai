# SignBridge AI – API Documentation

## 1. Public & User Express Endpoints (`backend/`)

Base URL (local): `http://localhost:5000`  
Base URL (production): `https://signbridge-backend-ycet.onrender.com`

### Health & Vocabulary
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Service metadata |
| `GET` | `/health` | Public | Express + PostgreSQL + Python ML health check |
| `GET` | `/api/signs` | Public | Active vocabulary labels and active `modelVersion` |

### Authentication (Admin-Only)
| Method | Endpoint | Auth | Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/admin/login` | Public | `{ email, password }` | Authenticates only `ADMIN` accounts (`403` for non-admin accounts) |
| `GET` | `/api/auth/me` | Admin JWT | — | Returns current admin profile |
| `PATCH` | `/api/auth/me` | Admin JWT | `{ name }` | Updates admin display name |
| `PATCH` | `/api/auth/me/password` | Admin JWT | `{ currentPassword, newPassword }` | Updates admin password |

### Recognition & History (Public User Access — No Login Required)
| Method | Endpoint | Auth | Input | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/predict` | Public (Optional JWT) | `multipart/form-data` (`file`) | Sends frame to Python ML, saves history, returns `{ sign, confidence, modelVersion, timestamp }` |
| `GET` | `/api/history` | Public (Optional JWT) | `?limit=50` | Returns recent public recognition history (`scope=all` available to authenticated `ADMIN`) |
| `DELETE` | `/api/history` | Public (Optional JWT) | — | Clears public recognition history |

---

## 2. Admin Express Endpoints (Requires `Bearer JWT` + `role === ADMIN`)

### Overview
- `GET /api/admin/overview` — Returns user counts, gesture counts, sample counts per gesture, active/latest model, and last training job.

### Gesture Management
- `GET /api/admin/gestures?includeDisabled=true` — Lists all gestures with valid/invalid sample counts.
- `POST /api/admin/gestures` — Body `{ label, displayName, description? }` creates a new gesture class.
- `PATCH /api/admin/gestures/:id` — Body `{ displayName?, description?, isEnabled? }` updates gesture metadata or enables/disables it.
- `DELETE /api/admin/gestures/:id` — Safely deletes custom gestures only when not protected (`isCore`), not in the active model, and having `0` samples.

### Dataset Management & Collection
- `GET /api/admin/dataset/summary` — Returns class distribution and dataset readiness validation (`isValid`, `errors`, `warnings`).
- `GET /api/admin/dataset/samples?gestureId=&isValid=&page=1&limit=20` — Paginated sample metadata.
- `POST /api/admin/dataset/samples/collect` — Multipart `file` + `gestureId` (+ optional `notes`). Extracts 63 features via MediaPipe, persists vector, creates metadata row.
- `PATCH /api/admin/dataset/samples/:id` — Body `{ isValid }` toggles sample validity.
- `DELETE /api/admin/dataset/samples/:id` — Removes sample from persistent storage and PostgreSQL.

### Model Training & Versions
- `POST /api/admin/training/start` — Body `{ nEstimators?, testSize? }`. Validates dataset, blocks concurrent jobs (`409`), queues job (`202 Accepted`), and runs training in background.
- `GET /api/admin/training/jobs?limit=30` — Lists training job history.
- `GET /api/admin/training/jobs/:id` — Returns detailed job status, logs, errors, and linked `ModelVersion`.
- `GET /api/admin/models` — Lists all trained model versions.
- `GET /api/admin/models/:id` — Returns model metrics, classification report, and confusion matrix.
- `POST /api/admin/models/:id/activate` — Tells Python ML to validate & load the model, then atomically marks it active in PostgreSQL.

---

## 3. Internal Python ML Microservice Endpoints (`ml-service/`)

All `/internal/*` endpoints require header `X-Service-Key: <ML_SERVICE_API_KEY>`.
- `GET /healthz` — Minimal container liveness probe (`{"status":"ok"}`).
- `GET /internal/health` — Model load status, active version, and labels.
- `POST /internal/landmarks` — Extracts & normalizes 63 features from uploaded image (`422` if no hand detected).
- `POST /internal/predict` — Extracts landmarks and predicts sign + confidence with active model.
- `POST /internal/dataset/samples` — Appends `{ sample_key, label, features }` to `dataset_samples.jsonl`.
- `DELETE /internal/dataset/samples/{sample_key}` — Deletes a sample vector by key.
- `POST /internal/train` — Starts background Random Forest training thread (`202`).
- `GET /internal/train/{job_id}` — Returns training job status, logs, and evaluation metrics.
- `POST /internal/models/activate` — Validates artifact path & 63-feature compatibility and hot-swaps active model.
