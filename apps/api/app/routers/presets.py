from fastapi import APIRouter

from ..services.presets import PRESETS

router = APIRouter()


@router.get("/api/presets")
def list_presets():
    return {"presets": PRESETS}
