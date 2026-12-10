from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm

from ...config import ACCESS_TOKEN_EXPIRE_MINUTES
from ...crud import auth as auth_crud
from ...dependencies import SessionDep
from ...schemas.auth import Token
from ...security import create_access_token
from .errors import error_response

router = APIRouter(tags=["authentication"])


@router.post("/token", response_model=Token, responses={401: error_response("Wrong login or password")})
def login(form_data: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep):
    """Login endpoint to get JWT token."""
    user = auth_crud.authenticate_user(session=session, username=form_data.username, password=form_data.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(user.id, expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    return {"access_token": access_token, "token_type": "bearer"}
