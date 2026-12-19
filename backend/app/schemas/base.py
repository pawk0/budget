from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Any, TypeVar

from pydantic import AfterValidator, AwareDatetime, BaseModel, BeforeValidator, ConfigDict, Field, model_validator
from pydantic.fields import FieldInfo
from pydantic.json_schema import SkipJsonSchema

MONETARY_FIELD = Annotated[Decimal, Field(max_digits=15, decimal_places=2)]
OPTIONAL_MONETARY_FIELD = MONETARY_FIELD | None
NOTE_FIELD = Annotated[str, Field(max_length=1000)]
EXCHANGE_RATE_FIELD = Annotated[Decimal, Field(max_digits=15, decimal_places=8, gt=0)]


def has_repeats(ids: list[int]) -> bool:
    return len(set(ids)) < len(ids)


def check_each_tag_once(tag_ids: list[int]) -> list[int]:
    if has_repeats(tag_ids):
        raise ValueError("Each tag can be given only once")
    return tag_ids


# The tags to attach to a new income, expense or transfer. Give it the default `Field(default_factory=list)`.
TAG_IDS_FIELD = Annotated[
    list[int], AfterValidator(check_each_tag_once), Field(description="Tags to attach, each at most once")
]


class BaseSchema(BaseModel):
    # Responses always carry every field, so their schemas mark fields with defaults required too.
    model_config = ConfigDict(from_attributes=True, json_schema_serialization_defaults_required=True)


T = TypeVar("T")

# A PATCH field that may be omitted but not set to null (BaseUpdateSchema rejects null). Give
# each field `= None` as its default: a default inside this generic alias would work at runtime,
# but type checkers would then take the field for a required constructor argument.
OptionalNotNull = Annotated[T | SkipJsonSchema[None], Field(json_schema_extra={"nullable": False})]


def datetime_utc_validator(value: datetime | str) -> datetime:
    if isinstance(value, datetime) and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    if isinstance(value, str):
        dt: datetime = datetime.fromisoformat(value)
        return datetime_utc_validator(dt)
    return value


# Timezone-aware datetime; a naive one (or ISO string without offset) is taken as UTC.
UTC_DATETIME_FIELD = Annotated[AwareDatetime, BeforeValidator(datetime_utc_validator)]


class BaseUpdateSchema(BaseModel):
    @model_validator(mode="before")
    @classmethod
    def auto_null_check(cls, data: Any) -> Any:
        if isinstance(data, dict):
            # Only check fields ACTUALLY PRESENT in the request
            for field_name, value in data.items():  # Iterate over provided fields
                field_info = cls.model_fields.get(field_name)
                if not field_info:
                    continue  # Skip extra fields (if any)

                # Check if this is an OptionalNotNull field
                if cls._is_optional_not_null(field_info) and value is None:
                    raise ValueError(f"{field_name} can be omitted but cannot be set to null")
        return data

    @classmethod
    def _is_optional_not_null(cls, field_info: FieldInfo) -> bool:
        # Check for our nullable=False marker
        extra = field_info.json_schema_extra  # a dict, or a callable that edits the schema
        return isinstance(extra, dict) and extra.get("nullable") is False
