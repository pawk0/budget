from typing import Annotated

from pydantic import ConfigDict, StringConstraints

from .base import BaseSchema, BaseUpdateSchema, OptionalNotNull

LOGIN_PATTERN = r"^[a-zA-Z0-9][a-zA-Z0-9_]*$"
LOGIN_CONSTRAINTS = StringConstraints(
    to_lower=True,  # Valid and properly used
    pattern=LOGIN_PATTERN,
    min_length=3,
    max_length=50,
)

PASSWORD_CONSTRAINTS = StringConstraints(min_length=5, max_length=255)


class UserBase(BaseSchema):
    login: Annotated[str, LOGIN_CONSTRAINTS]


class UserCreate(UserBase):
    password: Annotated[str, PASSWORD_CONSTRAINTS]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "login": "JohnDoe",  # Will be converted to lowercase
                "password": "SecretPassword123!",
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


class UserUpdate(BaseUpdateSchema):
    login: Annotated[OptionalNotNull[str], LOGIN_CONSTRAINTS] = None
    base_currency_id: OptionalNotNull[int] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "login": "JohnDoe_New",  # Will be converted to lowercase
                "base_currency_id": 2,
            }
        }
    )


class PasswordChange(BaseSchema):
    current_password: str
    new_password: Annotated[str, PASSWORD_CONSTRAINTS]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "current_password": "SecretPassword123!",
                "new_password": "NewPassword456!",
            }
        }
    )
