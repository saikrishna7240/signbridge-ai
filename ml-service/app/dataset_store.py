import csv
import json
import math
import os
import threading
from pathlib import Path

from .config import DATASETS_DIR, SAMPLES_STORE_PATH, SEED_CSV_PATH

EXPECTED_FEATURE_COUNT = 63
_store_lock = threading.Lock()


def validate_features(features: list[float]) -> list[float]:
    if not isinstance(features, list) or len(features) != EXPECTED_FEATURE_COUNT:
        raise ValueError(
            f"Expected {EXPECTED_FEATURE_COUNT} features, received {len(features) if isinstance(features, list) else 'invalid'}"
        )
    cleaned = []
    for val in features:
        num = float(val)
        if not math.isfinite(num):
            raise ValueError("Feature vector contains non-finite numbers")
        cleaned.append(num)
    return cleaned


def ensure_seed_store() -> Path:
    """
    If dataset_samples.jsonl does not yet exist and landmarks.csv is present,
    create dataset_samples.jsonl with deterministic keys (seed-00001, ...).
    """
    with _store_lock:
        if SAMPLES_STORE_PATH.exists():
            return SAMPLES_STORE_PATH

        DATASETS_DIR.mkdir(parents=True, exist_ok=True)
        if not SEED_CSV_PATH.exists():
            SAMPLES_STORE_PATH.write_text("", encoding="utf-8")
            return SAMPLES_STORE_PATH

        tmp_path = SAMPLES_STORE_PATH.with_suffix(".jsonl.tmp")
        with (
            SEED_CSV_PATH.open("r", encoding="utf-8", newline="") as csv_file,
            tmp_path.open("w", encoding="utf-8") as out_file,
        ):
            reader = csv.DictReader(csv_file)
            for idx, row in enumerate(reader, start=1):
                label = (row.get("label") or "").strip()
                if not label:
                    continue
                features = [float(row[f"f{i}"]) for i in range(EXPECTED_FEATURE_COUNT)]
                validate_features(features)
                record = {
                    "sample_key": f"seed-{idx:05d}",
                    "label": label,
                    "features": features,
                }
                out_file.write(json.dumps(record) + "\n")

        os.replace(tmp_path, SAMPLES_STORE_PATH)
        return SAMPLES_STORE_PATH


def append_sample(sample_key: str, label: str, features: list[float]) -> dict:
    cleaned = validate_features(features)
    ensure_seed_store()

    record = {
        "sample_key": sample_key,
        "label": label,
        "features": cleaned,
    }
    with _store_lock:
        with SAMPLES_STORE_PATH.open("a", encoding="utf-8") as f:
            f.write(json.dumps(record) + "\n")

    return {"sample_key": sample_key, "label": label, "feature_count": len(cleaned)}


def delete_sample(sample_key: str) -> bool:
    ensure_seed_store()
    removed = False
    with _store_lock:
        tmp_path = SAMPLES_STORE_PATH.with_suffix(".jsonl.tmp")
        with (
            SAMPLES_STORE_PATH.open("r", encoding="utf-8") as src,
            tmp_path.open("w", encoding="utf-8") as dst,
        ):
            for line in src:
                stripped = line.strip()
                if not stripped:
                    continue
                obj = json.loads(stripped)
                if obj.get("sample_key") == sample_key:
                    removed = True
                    continue
                dst.write(stripped + "\n")
        os.replace(tmp_path, SAMPLES_STORE_PATH)
    return removed


def load_samples_and_write_snapshot(
    sample_refs: list[dict], dataset_version: str
) -> tuple[list[list[float]], list[str], Path]:
    """
    Loads exact sample_key vectors requested by the Express/PostgreSQL registry
    and writes an immutable CSV snapshot for reproducibility.
    """
    ensure_seed_store()
    requested = {item["sample_key"]: item["label"] for item in sample_refs}
    if not requested:
        raise ValueError("No valid training samples were provided")

    by_key: dict[str, list[float]] = {}
    with _store_lock:
        with SAMPLES_STORE_PATH.open("r", encoding="utf-8") as f:
            for line in f:
                stripped = line.strip()
                if not stripped:
                    continue
                obj = json.loads(stripped)
                key = obj.get("sample_key")
                if key in requested:
                    by_key[key] = validate_features(obj["features"])

    X: list[list[float]] = []
    y: list[str] = []
    missing_keys = []

    for item in sample_refs:
        key = item["sample_key"]
        if key not in by_key:
            missing_keys.append(key)
            continue
        X.append(by_key[key])
        y.append(item["label"])

    if missing_keys:
        raise ValueError(
            f"{len(missing_keys)} sample(s) exist in database metadata but are missing from persistent feature storage"
        )

    snapshot_path = DATASETS_DIR / f"snapshot_{dataset_version}.csv"
    header = ["label"] + [f"f{i}" for i in range(EXPECTED_FEATURE_COUNT)]
    with snapshot_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        for label, features in zip(y, X):
            writer.writerow([label] + features)

    return X, y, snapshot_path
