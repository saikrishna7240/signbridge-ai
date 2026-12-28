import json
import os
import threading
from pathlib import Path
import joblib
import numpy as np

from .config import (
    ACTIVE_MODEL_META_PATH,
    DATA_DIR,
    DEFAULT_LABELS_PATH,
    DEFAULT_MODEL_PATH,
    MODELS_DIR,
)

EXPECTED_FEATURE_COUNT = 63

_model_lock = threading.Lock()
_active_model = None
_active_labels: list[str] | None = None
_active_version: str | None = None


def _resolve_safe_path(relative_or_name: str) -> Path:
    candidate = (DATA_DIR / relative_or_name).resolve()
    data_root = DATA_DIR.resolve()
    if data_root not in candidate.parents and candidate != data_root:
        raise ValueError("Invalid model artifact path outside persistent storage")
    return candidate


def _validate_loaded_model(model, labels: list[str]):
    if not isinstance(labels, list) or len(labels) < 2:
        raise ValueError("Labels file must contain at least 2 gesture labels")
    if getattr(model, "n_features_in_", EXPECTED_FEATURE_COUNT) != EXPECTED_FEATURE_COUNT:
        raise ValueError(
            f"Incompatible model feature count: expected {EXPECTED_FEATURE_COUNT}, got {getattr(model, 'n_features_in_', None)}"
        )
    if len(getattr(model, "classes_", [])) != len(labels):
        raise ValueError(
            "Model class count does not match labels.json length"
        )


def _persist_active_meta(version: str, artifact_path: str, labels_path: str):
    tmp = ACTIVE_MODEL_META_PATH.with_suffix(".json.tmp")
    tmp.write_text(
        json.dumps(
            {
                "version": version,
                "artifact_path": artifact_path,
                "labels_path": labels_path,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    os.replace(tmp, ACTIVE_MODEL_META_PATH)


def load_active_model():
    global _active_model, _active_labels, _active_version

    with _model_lock:
        if _active_model is not None and _active_labels is not None:
            return _active_model, _active_labels, _active_version

        version = "v1.0.0"
        model_path = DEFAULT_MODEL_PATH
        labels_path = DEFAULT_LABELS_PATH

        if ACTIVE_MODEL_META_PATH.exists():
            meta = json.loads(ACTIVE_MODEL_META_PATH.read_text(encoding="utf-8"))
            version = meta.get("version", version)
            model_path = _resolve_safe_path(meta["artifact_path"])
            labels_path = _resolve_safe_path(meta["labels_path"])
        elif not model_path.exists():
            fallback_model = DATA_DIR / "sign_model.joblib"
            fallback_labels = DATA_DIR / "labels.json"
            if fallback_model.exists() and fallback_labels.exists():
                model_path = fallback_model
                labels_path = fallback_labels

        if not model_path.exists() or not labels_path.exists():
            return None, [], None

        model = joblib.load(model_path)
        labels = json.loads(labels_path.read_text(encoding="utf-8"))
        _validate_loaded_model(model, labels)

        _active_model = model
        _active_labels = labels
        _active_version = version

        if not ACTIVE_MODEL_META_PATH.exists():
            rel_model = str(model_path.relative_to(DATA_DIR)).replace("\\", "/")
            rel_labels = str(labels_path.relative_to(DATA_DIR)).replace("\\", "/")
            _persist_active_meta(version, rel_model, rel_labels)

        return _active_model, _active_labels, _active_version


def activate_model_version(version: str, artifact_path: str, labels_path: str) -> dict:
    global _active_model, _active_labels, _active_version

    resolved_model = _resolve_safe_path(artifact_path)
    resolved_labels = _resolve_safe_path(labels_path)

    if not resolved_model.exists():
        raise FileNotFoundError(f"Model artifact not found: {artifact_path}")
    if not resolved_labels.exists():
        raise FileNotFoundError(f"Labels artifact not found: {labels_path}")

    new_model = joblib.load(resolved_model)
    new_labels = json.loads(resolved_labels.read_text(encoding="utf-8"))
    _validate_loaded_model(new_model, new_labels)

    with _model_lock:
        _active_model = new_model
        _active_labels = new_labels
        _active_version = version
        _persist_active_meta(version, artifact_path, labels_path)

    return {
        "version": version,
        "labels": new_labels,
        "class_count": len(new_labels),
    }


def predict_landmarks(features: list[float]) -> dict:
    model, labels, version = load_active_model()
    if model is None or not labels:
        raise RuntimeError("No trained sign model is currently active")

    arr = np.array(features, dtype=np.float32).reshape(1, -1)
    if arr.shape[1] != EXPECTED_FEATURE_COUNT:
        raise ValueError(
            f"Expected {EXPECTED_FEATURE_COUNT} features, received {arr.shape[1]}"
        )

    prediction = model.predict(arr)[0]
    probabilities = model.predict_proba(arr)[0]
    confidence = float(np.max(probabilities))
    label = labels[int(prediction)]

    return {
        "sign": label,
        "confidence": round(confidence, 4),
        "model_version": version,
    }
