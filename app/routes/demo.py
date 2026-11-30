from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import create_access_token
from app.database.dependencies import get_db
from app.repositories.user import UserRepository
from app.schemas.token import Token

router = APIRouter(prefix="/demo", tags=["Demo"])


# public on purpose: the login screen asks it to know whether to show the demo button
@router.get("/")
def demo_info():
    return {"enabled": settings.demo_mode}


@router.post("/login", response_model=Token)
def demo_login(db: Session = Depends(get_db)):
    """Enters as the shared demo user, with no password. Only exists while DEMO_MODE is on."""
    if not settings.demo_mode:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")

    user = UserRepository(db).get_by_email(settings.demo_email)

    if not user:
        # the nightly reset is running (or the demo was never loaded)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The demo is being prepared. Try again in a minute.",
        )

    return Token(access_token=create_access_token(data={"sub": user.email}))
