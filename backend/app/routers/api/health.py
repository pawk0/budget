from fastapi import APIRouter

from ...schemas.health import HealthResponse

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", response_model=HealthResponse)
def health_check():
    """Whether the API is up."""
    return {"status": "ok"}
