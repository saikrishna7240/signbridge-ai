import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR / ".env")

ML_SERVICE_PORT = int(os.getenv("ML_SERVICE_PORT", "8001"))
ML_SERVICE_API_KEY = os.getenv("ML_SERVICE_API_KEY", "")

DATA_DIR = Path(os.getenv("ML_DATA_DIR", str(BASE_DIR / "data"))).resolve()
MODELS_DIR = DATA_DIR / "models"
DATASETS_DIR = DATA_DIR / "datasets"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
DATASETS_DIR.mkdir(parents=True, exist_ok=True)

HAND_LANDMARKER_PATH = Path(
    os.getenv(
        "HAND_LANDMARKER_PATH",
        str(BASE_DIR / "models" / "hand_landmarker.task"),
    )
).resolve()

ACTIVE_MODEL_META_PATH = DATA_DIR / "active_model.json"
SAMPLES_STORE_PATH = DATASETS_DIR / "dataset_samples.jsonl"
SEED_CSV_PATH = DATASETS_DIR / "landmarks.csv"

DEFAULT_MODEL_PATH = MODELS_DIR / "model_v1.0.0.joblib"
DEFAULT_LABELS_PATH = MODELS_DIR / "labels_v1.0.0.json"
