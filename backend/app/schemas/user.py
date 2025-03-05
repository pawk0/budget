from typing import Optional, Annotated
from pydantic import ConfigDict, StringConstraints

from . import BaseSchema

LOGIN_PATTERN = r"^[a-zA-Z0-9][a-zA-Z0-9_]*$"
LOGIN_CONSTRAINTS = StringConstraints(
    to_lower=True,  # Valid and properly used
    pattern=LOGIN_PATTERN,
    min_length=3,
    max_length=50,
)

PASSWORD_CONSTRAINTS = StringConstraints(
    min_length=5,
    max_length=255
)


class UserBase(BaseSchema):
    login: Annotated[str, LOGIN_CONSTRAINTS]


class UserCreate(UserBase):
    password: Annotated[str, PASSWORD_CONSTRAINTS]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "login": "JohnDoe",  # Will be converted to lowercase
                "password": "SecretPassword123!"
            }
        }
    )


class UserResponse(UserBase):
    id: int
    base_currency_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "login": "johndoe",
                "base_currency_id": 1,
            }
        }
    )


class UserUpdate(BaseSchema):
    login: Annotated[Optional[str], LOGIN_CONSTRAINTS] = None
    password: Annotated[Optional[str], PASSWORD_CONSTRAINTS] = None
    base_currency_id: Optional[int] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "login": "JohnDoe_New",  # Will be converted to lowercase
                "password": "NewPassword456!",
                "base_currency_id": 2
            }
        }
    )
