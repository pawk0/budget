from .base import BaseSchema


class Token(BaseSchema):
    access_token: str
    token_type: str
    expires_in: int  # seconds until the access token expires; refresh before then
