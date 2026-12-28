# SignBridge AI – Local Setup Guide

## Prerequisites
- **Node.js** 20+ (`node -v`)
- **Python** 3.10 or 3.11 (`python --version`)
- **PostgreSQL** 15+ (local installation or managed cloud database such as Render / Neon / Supabase)
- Webcam and modern browser (Chrome, Edge, or Firefox)

---

## 1. Python ML Microservice Setup (`ml-service/`)

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `ml-service/.env` and set a strong shared secret for `ML_SERVICE_API_KEY`:
```env
ML_SERVICE_PORT=8001
ML_SERVICE_API_KEY=your-shared-internal-secret
ML_DATA_DIR=./data
HAND_LANDMARKER_PATH=./models/hand_landmarker.task
```

Start the ML service:
```powershell
python -m app.main
```

Verify health: `GET http://127.0.0.1:8001/healthz` -> `{"status":"ok"}`.

---

## 2. Node.js + Express + Prisma Setup (`backend/`)

```powershell
cd backend
npm install
copy .env.example .env
```

Edit `backend/.env` with your PostgreSQL connection string, JWT secret, and matching `ML_SERVICE_API_KEY`:
```env
NODE_ENV=development
PORT=5000
DATABASE_URL="postgresql://postgres:your_password@localhost:5432/signbridge_ai?schema=public"
JWT_SECRET="replace-with-a-long-random-secret"
JWT_EXPIRES_IN="7d"
CORS_ORIGINS="http://localhost:5173,http://127.0.0.1:5173"
ML_SERVICE_URL="http://127.0.0.1:8001"
ML_SERVICE_API_KEY="your-shared-internal-secret"
SEED_ADMIN_NAME="SignBridge Admin"
SEED_ADMIN_EMAIL="admin@signbridge.local"
SEED_ADMIN_PASSWORD="ChangeMeAdmin123!"
```

Generate Prisma Client, apply database schema, and seed baseline data:
```powershell
npx prisma generate
npx prisma migrate dev --name init
npm run seed
```

What `npm run seed` populates idempotently:
- Default Admin user from `SEED_ADMIN_*`
- All 12 baseline gesture classes (`hello`, `thank_you`, `yes`, `no`, `help`, `I`, `bye`, `good_morning`, `good_night`, `please`, `sorry`, `you`)
- 1,800 `dataset_samples` metadata rows linked to `ml-service/data/datasets/landmarks.csv`
- Baseline model `v1.0.0` marked active (`isActive: true`)
- 58 migrated recognition history rows from legacy SQLite

Start the Express API:
```powershell
npm run dev
```

---

## 3. React Frontend Setup (`frontend/`)

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.
- Public Sign Recognition & History (no login required): `/`
- Admin Portal (Admin login required): `/admin/login` (sign in using `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`)

---

## 4. Running Automated Tests

**Express Backend Tests**:
```powershell
cd backend
npm test
```

**Python ML Service Tests**:
```powershell
cd ml-service
.\.venv\Scripts\python.exe -m pytest -v
```
