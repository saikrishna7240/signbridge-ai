from datetime import datetime, timezone
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel, Field

from .bootstrap import bootstrap_persistent_storage
from .config import ML_SERVICE_PORT
from .dataset_store import (
    append_sample,
    delete_sample,
    ensure_seed_store,
)
from .model_manager import (
    activate_model_version,
    load_active_model,
    predict_landmarks,
)
from .security import verify_service_key
from .trainer import get_job_status, submit_training_job
from .vision import extract_landmarks_from_bytes


app = FastAPI(
    title="SignBridge Internal ML Microservice",
    version="2.0.0",
    description="Internal MediaPipe + Random Forest microservice for SignBridge AI.",
)


@app.on_event("startup")
def startup():
    bootstrap_persistent_storage()
    ensure_seed_store()
    load_active_model()


class SampleRecordRequest(BaseModel):
    sample_key: str = Field(min_length=1, max_length=100)
    label: str = Field(min_length=1, max_length=60)
    features: list[float] = Field(min_length=63, max_length=63)


class TrainSampleRef(BaseModel):
    sample_key: str
    label: str


class TrainingRequest(BaseModel):
    job_id: str
    version: str
    dataset_version: str
    samples: list[TrainSampleRef]
    n_estimators: int = Field(default=250, ge=50, le=500)
    test_size: float = Field(default=0.20, ge=0.1, le=0.4)
    random_state: int = 42


class ActivateModelRequest(BaseModel):
    version: str
    artifact_path: str
    labels_path: str


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/internal/health", dependencies=[Depends(verify_service_key)])
def internal_health():
    model, labels, version = load_active_model()
    return {
        "status": "ok",
        "model_loaded": model is not None,
        "active_version": version,
        "labels": labels,
    }


@app.post("/internal/landmarks", dependencies=[Depends(verify_service_key)])
async def extract_landmarks(file: UploadFile = File(...)):
    content = await file.read()
    extracted = extract_landmarks_from_bytes(content)
    if extracted is None:
        raise HTTPException(
            status_code=422,
            detail="No hand detected. Keep one hand clearly visible and try again.",
        )
    return extracted


@app.post("/internal/predict", dependencies=[Depends(verify_service_key)])
async def predict_from_image(file: UploadFile = File(...)):
    content = await file.read()
    extracted = extract_landmarks_from_bytes(content)
    if extracted is None:
        raise HTTPException(
            status_code=422,
            detail="No hand detected. Keep one hand clearly visible and try again.",
        )

    try:
        result = predict_landmarks(extracted["features"])
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        **result,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/internal/dataset/samples", dependencies=[Depends(verify_service_key)])
def save_dataset_sample(body: SampleRecordRequest):
    try:
        return append_sample(body.sample_key, body.label, body.features)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete(
    "/internal/dataset/samples/{sample_key}",
    dependencies=[Depends(verify_service_key)],
)
def remove_dataset_sample(sample_key: str):
    removed = delete_sample(sample_key)
    return {"removed": removed, "sample_key": sample_key}


@app.post("/internal/train", status_code=202, dependencies=[Depends(verify_service_key)])
def start_training(body: TrainingRequest):
    try:
        return submit_training_job(body.model_dump())
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc))


@app.get("/internal/train/{job_id}", dependencies=[Depends(verify_service_key)])
def training_status(job_id: str):
    job = get_job_status(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Training job not found")
    return job


@app.post("/internal/models/activate", dependencies=[Depends(verify_service_key)])
def activate_model(body: ActivateModelRequest):
    try:
        return activate_model_version(
            body.version, body.artifact_path, body.labels_path
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=ML_SERVICE_PORT, reload=False)
