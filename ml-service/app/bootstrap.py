import shutil
from pathlib import Path

from .config import BASE_DIR, DATA_DIR, DATASETS_DIR, MODELS_DIR

BUNDLED_DATA_DIR = (BASE_DIR / "data").resolve()

BASELINE_FILES = [
    ("models/model_v1.0.0.joblib", MODELS_DIR / "model_v1.0.0.joblib"),
    ("models/labels_v1.0.0.json", MODELS_DIR / "labels_v1.0.0.json"),
    ("models/metrics_v1.0.0.json", MODELS_DIR / "metrics_v1.0.0.json"),
    ("datasets/landmarks.csv", DATASETS_DIR / "landmarks.csv"),
]


def bootstrap_persistent_storage():
    """
    When deployed with an external persistent disk (e.g. ML_DATA_DIR=/var/data),
    seed baseline model and dataset files if they do not already exist in DATA_DIR.
    Never overwrites existing artifacts or datasets.
    """
    if DATA_DIR == BUNDLED_DATA_DIR:
        return

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    DATASETS_DIR.mkdir(parents=True, exist_ok=True)

    for rel_src, dst_path in BASELINE_FILES:
        src_path = BUNDLED_DATA_DIR / rel_src
        if src_path.exists() and not dst_path.exists():
            dst_path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_path, dst_path)
