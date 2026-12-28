from datetime import datetime, timezone
import json
import threading
import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split

from .config import DATA_DIR, MODELS_DIR
from .dataset_store import load_samples_and_write_snapshot

_jobs_lock = threading.Lock()
_training_active = False
_jobs: dict[str, dict] = {}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _run_training_worker(payload: dict):
    global _training_active
    job_id = payload["job_id"]
    version = payload["version"]
    dataset_version = payload["dataset_version"]
    sample_refs = payload["samples"]
    n_estimators = payload.get("n_estimators", 250)
    test_size = payload.get("test_size", 0.20)
    random_state = payload.get("random_state", 42)

    logs = [f"[{_now_iso()}] Starting training job {job_id} for model {version}."]

    try:
        X_list, y_list, snapshot_path = load_samples_and_write_snapshot(
            sample_refs, dataset_version
        )
        logs.append(
            f"[{_now_iso()}] Loaded {len(X_list)} validated samples. Snapshot saved to {snapshot_path.name}."
        )

        labels = sorted(set(y_list))
        if len(labels) < 2:
            raise ValueError("At least 2 gesture classes are required for training")

        counts = {label: y_list.count(label) for label in labels}
        insufficient = {k: v for k, v in counts.items() if v < 10}
        if insufficient:
            raise ValueError(
                f"Each class requires at least 10 samples for stratified split: {insufficient}"
            )

        label_to_id = {label: idx for idx, label in enumerate(labels)}
        y_ids = np.array([label_to_id[label] for label in y_list], dtype=np.int64)
        X = np.array(X_list, dtype=np.float32)

        X_train, X_test, y_train, y_test = train_test_split(
            X,
            y_ids,
            test_size=test_size,
            random_state=random_state,
            stratify=y_ids,
        )
        logs.append(
            f"[{_now_iso()}] Stratified split: {len(X_train)} train / {len(X_test)} test samples across {len(labels)} classes."
        )

        clf = RandomForestClassifier(
            n_estimators=n_estimators,
            random_state=random_state,
            n_jobs=-1,
            class_weight="balanced",
        )
        clf.fit(X_train, y_train)
        logs.append(f"[{_now_iso()}] RandomForestClassifier fit complete.")

        y_pred = clf.predict(X_test)
        acc = float(accuracy_score(y_test, y_pred))
        prec = float(precision_score(y_test, y_pred, average="weighted", zero_division=0))
        rec = float(recall_score(y_test, y_pred, average="weighted", zero_division=0))
        f1 = float(f1_score(y_test, y_pred, average="weighted", zero_division=0))

        report = classification_report(
            y_test, y_pred, target_names=labels, output_dict=True, zero_division=0
        )
        cm = confusion_matrix(y_test, y_pred).tolist()

        model_file = MODELS_DIR / f"model_{version}.joblib"
        labels_file = MODELS_DIR / f"labels_{version}.json"
        joblib.dump(clf, model_file)
        labels_file.write_text(json.dumps(labels, indent=2), encoding="utf-8")

        rel_model = str(model_file.relative_to(DATA_DIR)).replace("\\", "/")
        rel_labels = str(labels_file.relative_to(DATA_DIR)).replace("\\", "/")

        logs.append(
            f"[{_now_iso()}] Saved artifact {rel_model}. Accuracy={acc:.4f}, F1={f1:.4f}."
        )

        result = {
            "version": version,
            "dataset_version": dataset_version,
            "artifact_path": rel_model,
            "labels_path": rel_labels,
            "labels": labels,
            "sample_count": len(X),
            "class_count": len(labels),
            "train_count": len(X_train),
            "test_count": len(X_test),
            "accuracy": round(acc, 4),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1_score": round(f1, 4),
            "classification_report": report,
            "confusion_matrix": {
                "labels": labels,
                "matrix": cm,
            },
            "logs": "\n".join(logs),
        }

        with _jobs_lock:
            _jobs[job_id]["status"] = "COMPLETED"
            _jobs[job_id]["completed_at"] = _now_iso()
            _jobs[job_id]["result"] = result

    except Exception as exc:
        logs.append(f"[{_now_iso()}] ERROR: {exc}")
        with _jobs_lock:
            _jobs[job_id]["status"] = "FAILED"
            _jobs[job_id]["completed_at"] = _now_iso()
            _jobs[job_id]["error"] = str(exc)
            _jobs[job_id]["logs"] = "\n".join(logs)
    finally:
        with _jobs_lock:
            _training_active = False


def submit_training_job(payload: dict) -> dict:
    global _training_active
    job_id = payload["job_id"]

    with _jobs_lock:
        if _training_active:
            raise RuntimeError("A training job is already running in ML service")
        _training_active = True
        _jobs[job_id] = {
            "job_id": job_id,
            "status": "RUNNING",
            "started_at": _now_iso(),
            "completed_at": None,
            "result": None,
            "error": None,
        }

    thread = threading.Thread(target=_run_training_worker, args=(payload,), daemon=True)
    thread.start()

    return {
        "job_id": job_id,
        "status": "RUNNING",
    }


def get_job_status(job_id: str) -> dict | None:
    with _jobs_lock:
        return _jobs.get(job_id)
