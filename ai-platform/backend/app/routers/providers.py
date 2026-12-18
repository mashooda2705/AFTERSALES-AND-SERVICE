from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from ..db import User, get_db
from ..security import current_user

router = APIRouter(prefix="/api", tags=["providers"])


@router.get("/models")
async def list_models(request: Request, user: User = Depends(current_user)):
    models = await request.app.state.gateway.models()
    return [m.public() for m in models]


@router.get("/providers")
async def providers(request: Request, refresh: bool = False, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    # Refreshing re-lists models from every provider; limit it to admins to protect quotas.
    force = refresh and user.role in ("owner", "admin")
    return await request.app.state.gateway.provider_report(db, force=force)
