# SignBridge AI – Production Deployment Guide

## Deployed Production Services
- **React Frontend (Vercel)**: `https://signbridge-ai-dun.vercel.app`
- **Node.js + Express Backend (Render)**: `https://signbridge-backend-ycet.onrender.com`
- **Python FastAPI ML Microservice (Render Docker)**: `https://signbridge-ml-docker.onrender.com`
- **PostgreSQL Database**: Neon Managed PostgreSQL
- **Source Control**: `https://github.com/saikrishna7240/signbridge-ai` (with `.env` excluded by `.gitignore`)

---

## 1. Pre-Flight Production Readiness Checklist (Completed in Repo)
- **Prisma SQL Migration**: `backend/prisma/migrations/20261228000000_init/migration.sql` is committed so `npx prisma migrate deploy` creates all tables cleanly on Render.
- **Standalone Seed Manifest**: `backend/prisma/baseline/` bundles `labels_v1.0.0.json`, `metrics_v1.0.0.json`, `seed_manifest.json`, and `legacy_history.json` so `npm run seed` runs inside Render's `backend/` container without needing `../../ml-service/`.
- **ML Persistent Storage Bootstrap**: `ml-service/app/bootstrap.py` automatically seeds `/var/data` (`ML_DATA_DIR`) with `model_v1.0.0.joblib`, `labels_v1.0.0.json`, `metrics_v1.0.0.json`, and `landmarks.csv` on first boot if `/var/data` is empty, without ever overwriting newly trained models or datasets.
- **Python Version Pinned**: `ml-service/.python-version` (`3.11.9`) and `render.yaml` (`PYTHON_VERSION: 3.11.9`) ensure `mediapipe<0.11` and `opencv-python-headless` compatibility.
- **Production Guards**: `backend/src/config/env.js` requires `DATABASE_URL`, `JWT_SECRET`, `ML_SERVICE_URL`, `ML_SERVICE_API_KEY`, and `CORS_ORIGINS` when `NODE_ENV=production`; `frontend/src/api/client.js` only falls back to `http://localhost:5000` in development (`import.meta.env.DEV`).

---

## 2. Managed PostgreSQL (Neon / Render)
1. Provision a Managed PostgreSQL database (or use your existing Neon PostgreSQL database).
2. Run migrations and seed against it once:
   ```bash
   cd backend
   npx prisma migrate deploy
   npm run seed
   ```
3. Never commit `DATABASE_URL` or `.env` files to GitHub.

---

## 3. Deploy Python ML Microservice (Render)
Create a Render Web Service (or apply `render.yaml` Blueprint) using **Docker** runtime (`ml-service/Dockerfile` installs `libgles2`, `libegl1`, `libgl1`, and `libglib2.0-0` required by MediaPipe on Linux):
- **Root Directory**: `ml-service`
- **Runtime / Language**: `Docker`
- **Health Check Path**: `/healthz`
- **Persistent Disk**: Mount at `/var/data` (minimum 2 GB; requires Render Starter plan or higher) so trained `.joblib` models, `labels_*.json`, `active_model.json`, and `dataset_samples.jsonl` survive restarts and redeployments.
- **Environment Variables**:
  - `PYTHON_VERSION=3.11.9`
  - `ML_DATA_DIR=/var/data`
  - `HAND_LANDMARKER_PATH=./models/hand_landmarker.task`
  - `ML_SERVICE_API_KEY=<strong-random-shared-secret>`

---

## 4. Deploy Node.js + Express Backend (Render)
- **Root Directory**: `backend`
- **Runtime**: Node.js 20+
- **Build Command**: `npm install && npx prisma generate && npx prisma migrate deploy`
- **Start Command**: `npm start`
- **Health Check Path**: `/health`
- **Environment Variables**:
  - `NODE_ENV=production`
  - `DATABASE_URL=<managed-postgres-connection-string>`
  - `JWT_SECRET=<64-char-random-hex-secret>`
  - `JWT_EXPIRES_IN=7d`
  - `CORS_ORIGINS=https://signbridge-ai-dun.vercel.app`
  - `ML_SERVICE_URL=https://signbridge-ml-docker.onrender.com`
  - `ML_SERVICE_API_KEY=<matching-shared-secret>`
  - `SEED_ADMIN_NAME=SignBridge Admin`
  - `SEED_ADMIN_EMAIL=<your-admin-email>`
  - `SEED_ADMIN_PASSWORD=<strong-admin-password>`

If deploying to a fresh PostgreSQL instance, run `npm run seed` once from Render Shell after the first deploy.

---

## 5. Deploy React Frontend (Vercel)
1. Import the GitHub repository in Vercel with **Root Directory** set to `frontend`.
2. **Framework Preset**: `Vite` (`npm run build`, output directory `dist`).
3. **SPA Routing**: `frontend/vercel.json` rewrites all paths (`/(.*)`) to `/index.html` so direct navigation or browser refresh on `/admin/training` or `/admin/login` works without 404 errors.
4. **Environment Variable**:
   - `VITE_API_URL=https://signbridge-backend-ycet.onrender.com`
5. Vercel serves over HTTPS automatically, enabling `navigator.mediaDevices.getUserMedia` webcam access in production browsers.

---

## 6. Post-Deployment Verification Checklist
1. `GET https://signbridge-backend-ycet.onrender.com/health` returns `200 OK` with `services.express: "ok"`, `services.database: "ok"`, `services.mlService: "ok"`, `modelLoaded: true`.
2. Public `/` recognition page loads `/api/signs`, starts the webcam over HTTPS, predicts gestures, speaks via Web Speech API, and persists/clears history.
3. `/admin/login` authenticates your `ADMIN` account, loads Dashboard Overview metrics, manages gestures, collects webcam samples, triggers background training, renders evaluation reports & confusion matrices, and activates/rolls back model versions.
4. Restarting the ML service reloads the active model persisted in `/var/data/active_model.json`.
