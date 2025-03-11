from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated, TypeVar, Any
from pydantic import Field, BaseModel, ConfigDict, model_validator
from pydantic.fields import FieldInfo
from pydantic.json_schema import SkipJsonSchema

MONETARY_FIELD = Annotated[Decimal, Field(max_digits=15, decimal_places=2)]
OPTIONAL_MONETARY_FIELD = MONETARY_FIELD | None


class BaseSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)


T = TypeVar("T")

# Generic OptionalNotNull type
OptionalNotNull = Annotated[
    T | SkipJsonSchema[None],
    Field(
        default=None,
        json_schema_extra={"nullable": False}
    )
]


# TODO: use this validator in other datetime field schemas (now is used only in transfers)
def datetime_utc_validator(value: datetime | str) -> datetime:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
    if isinstance(value, str):
        dt: datetime = datetime.fromisoformat(value)
        return datetime_utc_validator(dt)
    return value


class BaseUpdateSchema(BaseModel):
    @model_validator(mode="before")
    def auto_null_check(cls, data: Any) -> Any:
        if isinstance(data, dict):
            # Only check fields ACTUALLY PRESENT in the request
            for field_name, value in data.items():  # Iterate over provided fields
                field_info = cls.model_fields.get(field_name)
                if not field_info:
                    continue  # Skip extra fields (if any)

                # Check if this is an OptionalNotNull field
                if cls._is_optional_not_null(field_info) and value is None:
                    raise ValueError(
                        f"{field_name} can be omitted but cannot be set to null"
                    )
        return data

    @classmethod
    def _is_optional_not_null(cls, field_info: FieldInfo) -> bool:
        # Check for our nullable=False marker
        return (
                field_info.json_schema_extra is not None
                and field_info.json_schema_extra.get("nullable") is False
        )
