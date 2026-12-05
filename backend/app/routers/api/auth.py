from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlmodel import Session

from backend.app.crud import auth as auth_crud
from backend.app.database import get_session
from backend.app.schemas import Token

router = APIRouter(tags=["authentication"])


@router.post("/token", response_model=Token)
def login_for_access_token(
        form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
        session: Session = Depends(get_session)
):
    """Login endpoint to get JWT token."""
    return auth_crud.authenticate_user(
        session=session,
        username=form_data.username,
        password=form_data.password
    )
