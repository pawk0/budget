"""Sign-in, token refresh and logout.

Signing in returns a short-lived access token, for the `Authorization: Bearer` header, and sets the refresh token as an
httpOnly cookie. Before the access token expires (`expires_in`), or on a 401, the client gets a new one from
`/refresh`, which sends the cookie along; a browser client must make that request with credentials included.
"""

from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from fastapi.security import OAuth2PasswordRequestForm

from ...config import ACCESS_TOKEN_EXPIRE_MINUTES, REFRESH_COOKIE_SECURE, REFRESH_TOKEN_EXPIRE_DAYS
from ...crud import auth as auth_crud
from ...dependencies import SessionDep
from ...models.login_session import LoginSession
from ...schemas.auth import Token
from ...security import REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH, create_access_token
from ...utils import commit
from .errors import error_response

router = APIRouter(prefix="/auth", tags=["authentication"])

RefreshTokenCookie = Annotated[str | None, Cookie(alias=REFRESH_COOKIE_NAME, include_in_schema=False)]


def issue_tokens(response: Response, login_session: LoginSession, refresh_token: str) -> Token:
    """A new access token for the session, with the refresh token cookie (re)set to last as long as the session."""
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        refresh_token,
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
        path=REFRESH_COOKIE_PATH,
        secure=REFRESH_COOKIE_SECURE,
        httponly=True,
        samesite="strict",
    )
    return Token(
        access_token=create_access_token(login_session.user_id, login_session.id),
        token_type="bearer",  # noqa: S106
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/login", response_model=Token, responses={401: error_response("Wrong login or password")})
def login(form_data: Annotated[OAuth2PasswordRequestForm, Depends()], session: SessionDep, response: Response):
    """Sign in with login and password."""
    user = auth_crud.authenticate_user(session=session, username=form_data.username, password=form_data.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    login_session, refresh_token = auth_crud.create_login_session(session, user)
    commit(session)
    return issue_tokens(response, login_session, refresh_token)


@router.post(
    "/refresh", response_model=Token, responses={401: error_response("Not signed in, or the session has ended")}
)
def refresh(session: SessionDep, response: Response, refresh_token: RefreshTokenCookie = None):
    """A new access token from the refresh token cookie; each refresh keeps the session alive for longer."""
    if not refresh_token or (login_session := auth_crud.refresh_login_session(session, refresh_token)) is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not signed in or session expired")

    commit(session)
    return issue_tokens(response, login_session, refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(session: SessionDep, response: Response, refresh_token: RefreshTokenCookie = None) -> None:
    """End the session of the refresh token cookie, and its access tokens with it. Succeeds when signed out already."""
    if refresh_token:
        auth_crud.end_login_session(session, refresh_token)
        commit(session)
    response.delete_cookie(
        REFRESH_COOKIE_NAME, path=REFRESH_COOKIE_PATH, secure=REFRESH_COOKIE_SECURE, httponly=True, samesite="strict"
    )
