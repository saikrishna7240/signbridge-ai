# SignBridge AI – Project Audit & Migration Plan

## 1. Executive Summary

This document presents a thorough technical audit of the existing **SignBridge AI** repository (`c:\Users\saikr\Downloads\ai-project\SignBridge`) prior to migrating the application backend to **Node.js + Express.js + PostgreSQL (Prisma)**, retaining **Python + FastAPI** as an internal ML microservice, and adding an **Admin Dashboard** with dynamic dataset collection, background ML model training, evaluation, and model version management.

All findings below are verified directly from source files, existing datasets (`dataset/landmarks.csv`), SQLite data (`backend/data/signbridge.db`), and the serialized Random Forest artifact (`backend/data/sign_model.joblib`).

---

## 2. Existing Architecture

Currently, SignBridge AI uses a **two-tier architecture** plus standalone offline Python scripts:

```text
[React + Vite SPA]  -- HTTP (multipart/form-data, JSON) -->  [FastAPI Backend (Port 8000/8001)]
                                                                 |-- OpenCV + MediaPipe HandLandmarker
                                                                 |-- scikit-learn RandomForestClassifier
                                                                 |-- SQLite (backend/data/signbridge.db)
                                                                 '-- Model files (sign_model.joblib, labels.json)

[Offline CLI Scripts (ai/)]
  |-- ai/collect_data.py  --> OpenCV webcam --> MediaPipe --> dataset/landmarks.csv
  '-- ai/train_model.py   --> dataset/landmarks.csv --> RandomForest --> backend/data/sign_model.joblib + labels.json
```

---

## 3. Existing Features

1. **Real-Time Sign Recognition (Frontend + FastAPI)**:
   - Captures 640×480 webcam frames in the browser (`navigator.mediaDevices.getUserMedia`).
   - Encodes frames as JPEG (`quality=0.82`) via an offscreen `<canvas>` and posts them every `900 ms` (or manually via **Analyze Now**) to `POST /api/predict`.
   - Displays the recognized sign label, confidence percentage bar, and timestamp.
2. **Text-to-Speech Output**:
   - Uses browser `window.speechSynthesis` (`SpeechSynthesisUtterance` at `rate = 0.9`) to speak the predicted sign label (`sign.replaceAll("_", " ").toLowerCase()`).
3. **Recognition History**:
   - Stores every successful prediction (`sign`, `confidence`, `created_at`) in SQLite (`recognition_history` table).
   - Displays the most recent 12 items (`GET /api/history?limit=12`) and allows clearing all rows (`DELETE /api/history`).
4. **Offline Dataset Collection & Training (`ai/`)**:
   - Interactive CLI script (`ai/collect_data.py`) records 150 normalized 63-feature samples per sign into `dataset/landmarks.csv`.
   - Offline training script (`ai/train_model.py`) trains a `RandomForestClassifier` on `dataset/*.csv` and writes `backend/data/sign_model.joblib` and `backend/data/labels.json`.

---

## 4. Existing Technology Stack & Dependencies

### Frontend (`frontend/`)
- **Framework**: React `^19.0.0`, Vite `^7.0.0`, `@vitejs/plugin-react` `^5.0.0`
- **Styling**: Plain CSS (`frontend/src/styles.css`, 496 lines) with Google Fonts (`DM Sans`, `Space Grotesk`) and custom CSS variables (`--accent: #315c42`, `--ink: #172018`, `#f3f5ef` background). No Tailwind CSS.
- **Files**:
  - `frontend/index.html`
  - `frontend/src/main.jsx`
  - `frontend/src/App.jsx` (274 lines — single-page component containing camera loop, prediction display, speech synthesis, and history list)
  - `frontend/src/styles.css`
  - `frontend/vite.config.js`

### Python Backend (`backend/`)
- **Dependencies** (`backend/requirements.txt`):
  - `fastapi>=0.115,<1`
  - `uvicorn[standard]>=0.30,<1`
  - `python-multipart>=0.0.9,<1`
  - `opencv-python>=4.10,<5`
  - `mediapipe>=0.10,<0.11` (verified installed in `ai/.venv`: `0.10.35`)
  - `numpy>=1.26,<3`
  - `scikit-learn>=1.5,<2` (verified installed in `ai/.venv`: `1.9.1`)
  - `joblib>=1.4,<2`
  - `pydantic>=2.7,<3`
- **Files**:
  - `backend/app/config.py`: Path constants (`BASE_DIR`, `DATA_DIR`, `MODEL_PATH`, `LABELS_PATH`, `DB_PATH`) and `ALLOWED_ORIGINS` (`localhost:5173`, `127.0.0.1:5173`).
  - `backend/app/db.py`: SQLite connection manager and `recognition_history` table creation.
  - `backend/app/vision.py`: OpenCV JPEG decoding + MediaPipe `HandLandmarker` Tasks API (`backend/models/hand_landmarker.task`) + 63-feature normalization.
  - `backend/app/model.py`: Singleton lazy loader for `sign_model.joblib` and `labels.json`, plus `predict_landmarks(landmarks)`.
  - `backend/app/main.py`: FastAPI routes (`/`, `/health`, `/api/signs`, `/api/predict`, `/api/history`).

### Offline AI Scripts (`ai/` & `dataset/`)
- **Dependencies** (`ai/requirements.txt`): `opencv-python`, `mediapipe`, `numpy`, `scikit-learn`, `joblib`.
- **Files**:
  - `ai/collect_data.py` (510 lines)
  - `ai/train_model.py` (263 lines)
  - `dataset/landmarks.csv` (1,800 samples, header `label,f0..f62`)
  - `backend/data/sign_model.joblib` (`RandomForestClassifier`, `n_features_in_ = 63`, 12 classes `0..11`)
  - `backend/data/labels.json` (`["I", "bye", "good_morning", "good_night", "hello", "help", "no", "please", "sorry", "thank_you", "yes", "you"]`)
  - `backend/data/signbridge.db` (58 rows in `recognition_history`)

---

## 5. Existing API Endpoints (`backend/app/main.py`)

| Method | Path | Input | Behavior | Output |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | None | Service info | `{ name, status, docs }` |
| `GET` | `/health` | None | Calls `load_model()` | `{ status, model_loaded, labels }` |
| `GET` | `/api/signs` | None | Calls `load_model()` | `{ signs: labels }` |
| `POST` | `/api/predict` | `multipart/form-data` (`file`) | Extracts 63 features, predicts RF class, inserts into SQLite | `{ sign, confidence, timestamp }` (422 if no hand, 503 if model error) |
| `GET` | `/api/history` | `limit` (1–200, default 50) | Reads `recognition_history` DESC | `{ items: [{ id, sign, confidence, created_at }] }` |
| `DELETE` | `/api/history` | None | Deletes all rows from `recognition_history` | `{ message: "History cleared" }` |

---

## 6. Verified ML Workflow, Landmark Extraction & Feature Format

**CRITICAL COMPATIBILITY SPECIFICATION** — All future collection, training, and prediction must strictly preserve this exact pipeline:

1. **Image Decoding & Color Conversion**:
   - Bytes decoded with `cv2.imdecode(np.frombuffer(image_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)`.
   - Converted from BGR to RGB via `cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)`.
   - Wrapped in `mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)`.
2. **MediaPipe Hand Landmarker**:
   - Tasks API: `mediapipe.tasks.python.vision.HandLandmarker` using `hand_landmarker.task`.
   - Configuration: `RunningMode.IMAGE`, `num_hands=1`, `min_hand_detection_confidence=0.5`, `min_hand_presence_confidence=0.5`, `min_tracking_confidence=0.5`.
   - Takes `result.hand_landmarks[0]` (21 landmarks in MediaPipe canonical order `0..20`).
3. **Feature Normalization & Ordering** (`vision.py` & `ai/collect_data.py`):
   - Raw matrix `points` of shape `(21, 3)` (`float32`): `[landmark.x, landmark.y, landmark.z]`.
   - **Translation normalization (wrist origin)**: `points = points - points[0]`.
   - **Scale normalization (2D XY max Euclidean norm)**:
     `scale = np.max(np.linalg.norm(points[:, :2], axis=1))`
     `if scale > 1e-6: points = points / scale`
     *(Note: `scale` is computed from X and Y only `[:, :2]`, and divides all 3 coordinates X, Y, Z.)*
   - **Flattening / Ordering**: `points.flatten().tolist()` -> 63 floats ordered `[x0, y0, z0, x1, y1, z1, ..., x20, y20, z20]` corresponding to CSV columns `f0..f62`.
4. **Model Training (`ai/train_model.py`)**:
   - Reads `label` + `f0..f62` from CSV.
   - `labels = sorted(set(y))`; `label_to_id = {label: i for i, label in enumerate(labels)}`.
   - Stratified 80/20 split: `train_test_split(X, y_ids, test_size=0.20, random_state=42, stratify=y_ids)`.
   - Classifier: `RandomForestClassifier(n_estimators=250, random_state=42, n_jobs=-1, class_weight="balanced")`.
   - Inference: `model.predict(features)[0]` mapped via `labels[int(prediction)]`, confidence `float(np.max(model.predict_proba(features)[0]))` rounded to 4 decimals.
5. **Existing Dataset & Preserved Classes**:
   - `dataset/landmarks.csv` contains **1,800 samples** across **12 classes** (150 per class):
     `I`, `bye`, `good_morning`, `good_night`, `hello`, `help`, `no`, `please`, `sorry`, `thank_you`, `yes`, `you`.
   - Includes all 5 core requested classes (`hello`, `thank_you`, `yes`, `no`, `help`) plus 7 additional classes. All 12 classes must be preserved in PostgreSQL and model compatibility checks.

---

## 7. Identified Bugs, Security Issues, Duplication & Architectural Problems

### Security Issues
1. **Committed Database Credentials in `.env.example`**: `backend/.env.example` contains an actual PostgreSQL URI with username, password, and host (`postgresql://xevoprop_db_user:...@dpg-daqfturtqb8s739ttu60-a/xevoprop_db`). This must be scrubbed and replaced with safe placeholder values.
2. **Unauthenticated Destructive API**: `DELETE /api/history` deletes all users' recognition history with zero authentication or authorization.
3. **No User/Admin Authentication**: No JWT, password hashing, or RBAC exists. Anyone can hit any endpoint.
4. **Public Exposure of ML Service**: FastAPI is directly exposed to browsers with no internal service token or separation from application logic.

### Bugs & Runtime Issues
5. **Broken `start_backend.bat` Entry Point**: `start_backend.bat` executes `python -m app.main`, but `backend/app/main.py` has no `if __name__ == "__main__":` block, so it exits immediately without starting `uvicorn`.
6. **Port Mismatch**: `README.md` documents port `8000`, while `frontend/src/App.jsx` defaults to `http://127.0.0.1:8001`.
7. **Per-Request MediaPipe Initialization**: `vision.py` creates and destroys a `vision.HandLandmarker` instance inside `extract_landmarks_from_bytes()` on every single frame prediction, causing high latency and memory churn.
8. **`/health` Throws 500 When Model Missing**: `health()` calls `load_model()` without catching `FileNotFoundError`, crashing the health endpoint if no model file is present yet.
9. **React Prediction Loop Stale Closure**: `startPredictionLoop()` in `App.jsx` reads `cameraOn` state before React re-renders (`if (!cameraOn && !videoRef.current?.srcObject)`), and `predictCurrentFrame` checks stale `busy` inside `setTimeout` callbacks.
10. **Documentation / Script Drift**:
    - `README.md` and `train_example.bat` pass `--label` and `--samples` CLI flags to `ai/collect_data.py`, which does not accept any CLI flags (it uses `input()` prompts).
    - `ai/collect_data.py` defines `"I am saikrishna"` in `SIGNS`, whereas `dataset/landmarks.csv` and `backend/data/labels.json` actually use `"I"`.
    - `backend/.env.example` defines `DATABASE_URL`, but `backend/app/db.py` ignores it and hardcodes SQLite.

### Duplication & Architectural Limitations
11. **Duplicated Normalization Logic**: `ai/collect_data.py` (`normalize_landmarks`) duplicates the exact translation + 2D scale normalization in `backend/app/vision.py`.
12. **Monolithic Backend**: FastAPI mixes application database/history concerns with ML inference.
13. **No Dynamic Training or Model Versioning**: Training overwrites `sign_model.joblib` and `labels.json` in place, stores no training metrics, confusion matrix, or dataset snapshot, cannot run from the UI, and requires a backend restart to reload.

---

## 8. Migration Strategy & Proposed Architecture

### Target 4-Tier Architecture

```text
+-------------------------------------------------------------------+
| React + Vite Frontend (Vercel)                                    |
|  - Public / User Routes: Login, Register, Sign Recognition, History|
|  - Admin Routes (RBAC): Overview, Gestures, Dataset Collection,   |
|    Dataset Mgmt, Model Training, Evaluation, Versions, History,   |
|    Profile & Settings                                             |
+---------------------------------+---------------------------------+
                                  | HTTPS REST + JWT (Bearer)
                                  v
+-------------------------------------------------------------------+
| Node.js + Express.js Main Backend (Render)                        |
|  - Auth & RBAC (JWT + bcrypt, USER / ADMIN)                       |
|  - Validation, Error Handling, Secure CORS, Helmet, Rate Limiting |
|  - Gesture CRUD, Dataset Metadata & Sample CRUD, History CRUD     |
|  - Training Job Orchestration (async background tracking)         |
|  - Model Version Registry & Safe Activation / Rollback            |
|  - Prisma ORM -> PostgreSQL                                       |
+----------------+----------------------------------+---------------+
                 |                                  | Internal HTTP + X-Service-Key
                 v                                  v
+-----------------------------+    +--------------------------------+
| PostgreSQL (Managed DB)     |    | Python FastAPI ML Microservice |
|  - users                    |    |  - /internal/health            |
|  - gestures                 |    |  - /internal/landmarks         |
|  - dataset_samples          |    |  - /internal/predict           |
|  - training_jobs            |    |  - /internal/train             |
|  - model_versions           |    |  - /internal/models/activate   |
|  - recognition_history      |    |  - Persistent Storage:         |
+-----------------------------+    |    - landmarks CSV / snapshots |
                                   |    - versioned .joblib models  |
                                   +--------------------------------+
```

### Phased Execution Plan
1. **Phase 1 (Complete)**: Audit existing repository, verify ML feature pipeline, inspect `landmarks.csv` (1,800 rows) and `signbridge.db` (58 rows).
2. **Phase 2**: Scaffold `backend/` Node.js + Express + Prisma + PostgreSQL schema, scrub leaked credentials, preserve existing `backend/` Python ML code into `ml-service/` cleanly.
3. **Phase 3**: Implement JWT + bcrypt authentication, USER/ADMIN RBAC, user recognition history APIs, gesture & dataset APIs.
4. **Phase 4**: Refactor Python FastAPI into `ml-service/` (keeping `backend/models/hand_landmarker.task` and existing `sign_model.joblib`/`labels.json` intact as `v1.0.0`), add service-key auth, cached `HandLandmarker`, landmark extraction endpoint, prediction endpoint, and background-friendly training/evaluation/activation endpoints.
5. **Phase 5**: Seed PostgreSQL with existing 12 gestures (preserving `hello`, `thank_you`, `yes`, `no`, `help`, etc.), import the 1,800 existing samples from `dataset/landmarks.csv`, register `v1.0.0` active model, and import the 58 SQLite recognition history rows.
6. **Phase 6–10**: Build modular React + Vite frontend with separate CSS files, user recognition view, and full 10-page Admin Dashboard (Overview, Gesture Management, Webcam Dataset Collection, Dataset Management, Model Training, Model Evaluation, Model Version Management, Training History, Admin Profile & Settings).
7. **Phase 11–12**: Run full end-to-end integration tests (auth, RBAC, prediction, collection, background training, evaluation, activation/rollback, failure scenarios) and prepare Render/Vercel deployment configs and all 7 documentation files.
