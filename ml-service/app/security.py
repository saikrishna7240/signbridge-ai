import hmac
from fastapi import Header, HTTPException, status
from .config import ML_SERVICE_API_KEY


def verify_service_key(x_service_key: str | None = Header(default=None)):
    if not ML_SERVICE_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="ML_SERVICE_API_KEY is not configured",
        )

    if not x_service_key or not hmac.compare_digest(
        x_service_key, ML_SERVICE_API_KEY
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal service key",
        )
