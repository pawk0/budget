from typing import Annotated

from pydantic import ConfigDict, Field

from .base import NOTE_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull


class LiabilityCategoryBase(BaseSchema):
    name: Annotated[str, Field(min_length=3, max_length=30)]
    note: NOTE_FIELD = ""


class LiabilityCategoryCreate(LiabilityCategoryBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Hire Purchase",
                "note": "For electronics",
            }
        }
    )


class LiabilityCategoryResponse(LiabilityCategoryBase):
    id: int
    user_id: int

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "name": "Hire Purchase",
                "note": "For electronics",
            }
        }
    )


class LiabilityCategoryUpdate(BaseUpdateSchema):
    name: Annotated[OptionalNotNull[str], Field(min_length=3, max_length=30)] = None
    note: OptionalNotNull[NOTE_FIELD] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "name": "Cash Loan",
                "note": "Personal loan",
            }
        }
    )
