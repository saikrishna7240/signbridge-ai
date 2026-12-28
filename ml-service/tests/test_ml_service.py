import csv
import json
import os
from pathlib import Path
from types import SimpleNamespace
import time

os.environ.setdefault("ML_SERVICE_API_KEY", "test-internal-key")

import numpy as np
from fastapi.testclient import TestClient

from app.config import DATA_DIR, MODELS_DIR, SEED_CSV_PATH
from app.main import app
from app.model_manager import predict_landmarks
from app.vision import normalize_hand_landmarks


HEADERS = {"X-Service-Key": "test-internal-key"}


def test_auth_required():
    with TestClient(app) as client:
        res_missing = client.get("/internal/health")
        assert res_missing.status_code == 401

        res_wrong = client.get("/internal/health", headers={"X-Service-Key": "wrong"})
        assert res_wrong.status_code == 401


def test_health_loads_baseline_model():
    with TestClient(app) as client:
        res = client.get("/internal/health", headers=HEADERS)
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["model_loaded"] is True
        assert "hello" in body["labels"]
        assert "thank_you" in body["labels"]
        assert "yes" in body["labels"]
        assert "no" in body["labels"]
        assert "help" in body["labels"]


def test_landmark_normalization_invariants():
    landmarks = [
        SimpleNamespace(x=0.5 + i * 0.01, y=0.5 + i * 0.005, z=-0.02 * i)
        for i in range(21)
    ]
    result = normalize_hand_landmarks(landmarks)
    features = result["features"]
    assert len(features) == 63
    # Wrist at index 0 must be translated to origin (0, 0, 0)
    assert np.allclose(features[:3], [0.0, 0.0, 0.0], atol=1e-6)
    # 2D XY distance from wrist must be normalized <= 1.0
    pts = np.array(features, dtype=np.float32).reshape(21, 3)
    max_xy = float(np.max(np.linalg.norm(pts[:, :2], axis=1)))
    assert np.isclose(max_xy, 1.0, atol=1e-5)


def test_predict_from_real_csv_sample_and_validation():
    with SEED_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
        row = next(csv.DictReader(f))
    features = [float(row[f"f{i}"]) for i in range(63)]

    pred = predict_landmarks(features)
    assert isinstance(pred["sign"], str)
    assert 0.0 <= pred["confidence"] <= 1.0

    # Reject wrong feature count
    try:
        predict_landmarks(features[:10])
        assert False, "Expected ValueError for 10 features"
    except ValueError:
        pass


def test_no_hand_returns_422():
    # Minimal 1x1 black PNG bytes
    import cv2

    blank = np.zeros((120, 120, 3), dtype=np.uint8)
    ok, buf = cv2.imencode(".jpg", blank)
    assert ok

    with TestClient(app) as client:
        res = client.post(
            "/internal/landmarks",
            headers=HEADERS,
            files={"file": ("blank.jpg", buf.tobytes(), "image/jpeg")},
        )
        assert res.status_code == 422

        res_pred = client.post(
            "/internal/predict",
            headers=HEADERS,
            files={"file": ("blank.jpg", buf.tobytes(), "image/jpeg")},
        )
        assert res_pred.status_code == 422


def test_dataset_sample_crud_and_validation():
    with TestClient(app) as client:
        bad = client.post(
            "/internal/dataset/samples",
            headers=HEADERS,
            json={"sample_key": "test-bad", "label": "hello", "features": [0.1] * 10},
        )
        assert bad.status_code == 422

        sample_key = "pytest-sample-001"
        good = client.post(
            "/internal/dataset/samples",
            headers=HEADERS,
            json={"sample_key": sample_key, "label": "hello", "features": [0.0] * 63},
        )
        assert good.status_code == 200
        assert good.json()["feature_count"] == 63

        deleted = client.delete(
            f"/internal/dataset/samples/{sample_key}",
            headers=HEADERS,
        )
        assert deleted.status_code == 200
        assert deleted.json()["removed"] is True


def test_background_training_and_activation_validation():
    sample_refs = []
    with TestClient(app) as client:
        # Use 24 existing seed samples across 2 classes (12 each)
        with (DATA_DIR / "datasets" / "dataset_samples.jsonl").open(
            "r", encoding="utf-8"
        ) as f:
            counts = {"hello": 0, "yes": 0}
            for line in f:
                obj = json.loads(line)
                lbl = obj["label"]
                if lbl in counts and counts[lbl] < 12:
                    sample_refs.append(
                        {"sample_key": obj["sample_key"], "label": lbl}
                    )
                    counts[lbl] += 1
                if all(v >= 12 for v in counts.values()):
                    break

        job_id = "pytest-job-001"
        version = "v9.9.9-test"
        ds_version = "ds-pytest-001"

        try:
            start_res = client.post(
                "/internal/train",
                headers=HEADERS,
                json={
                    "job_id": job_id,
                    "version": version,
                    "dataset_version": ds_version,
                    "samples": sample_refs,
                    "n_estimators": 50,
                    "test_size": 0.2,
                },
            )
            assert start_res.status_code == 202

            status_body = None
            for _ in range(30):
                poll = client.get(f"/internal/train/{job_id}", headers=HEADERS)
                assert poll.status_code == 200
                status_body = poll.json()
                if status_body["status"] in ("COMPLETED", "FAILED"):
                    break
                time.sleep(0.2)

            assert status_body is not None
            assert status_body["status"] == "COMPLETED"
            result = status_body["result"]
            assert 0.0 <= result["accuracy"] <= 1.0
            assert "confusion_matrix" in result
            assert result["class_count"] == 2

            # Path traversal must be rejected
            bad_act = client.post(
                "/internal/models/activate",
                headers=HEADERS,
                json={
                    "version": "bad",
                    "artifact_path": "../../etc/passwd",
                    "labels_path": "models/labels_v1.0.0.json",
                },
            )
            assert bad_act.status_code == 400
        finally:
            # Clean up temporary test artifacts
            for p in [
                MODELS_DIR / f"model_{version}.joblib",
                MODELS_DIR / f"labels_{version}.json",
                DATA_DIR / "datasets" / f"snapshot_{ds_version}.csv",
            ]:
                if p.exists():
                    p.unlink()
