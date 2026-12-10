from typing import Annotated

from pydantic import ConfigDict, Field

from .base import MONETARY_FIELD, NOTE_FIELD, UTC_DATETIME_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull

INSTALLMENT_COUNT_FIELD = Annotated[int, Field(gt=0)]
POSITIVE_MONETARY_FIELD = Annotated[MONETARY_FIELD, Field(gt=0)]


class LiabilityBase(BaseSchema):
    bank_account_id: int
    liability_category_id: int
    product_id: int | None = None
    principal_amount: POSITIVE_MONETARY_FIELD
    start_date: UTC_DATETIME_FIELD
    installment_count: INSTALLMENT_COUNT_FIELD | None = None
    installment_amount: POSITIVE_MONETARY_FIELD | None = None
    note: NOTE_FIELD = ""


class LiabilityCreate(LiabilityBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_id": 3,
                "liability_category_id": 1,
                "product_id": 1,
                "principal_amount": "5000.00",
                "start_date": "2024-03-15T10:00:00Z",
                "installment_count": 10,
                "installment_amount": "500.00",
                "note": "0% APR over 10 months",
            }
        }
    )


class LiabilityResponse(LiabilityBase):
    id: int
    user_id: int
    total_borrowed: MONETARY_FIELD
    total_repaid: MONETARY_FIELD
    amount_owed: MONETARY_FIELD
    is_settled: bool

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "bank_account_id": 3,
                "liability_category_id": 1,
                "product_id": 1,
                "principal_amount": "5000.00",
                "start_date": "2024-03-15T10:00:00Z",
                "installment_count": 10,
                "installment_amount": "500.00",
                "note": "0% APR over 10 months",
                "total_borrowed": "5000.00",
                "total_repaid": "500.00",
                "amount_owed": "4500.00",
                "is_settled": False,
            }
        }
    )


class LiabilityUpdate(BaseUpdateSchema):
    bank_account_id: OptionalNotNull[int] = None
    liability_category_id: OptionalNotNull[int] = None
    product_id: int | None = None
    principal_amount: OptionalNotNull[POSITIVE_MONETARY_FIELD] = None
    start_date: OptionalNotNull[UTC_DATETIME_FIELD] = None
    installment_count: INSTALLMENT_COUNT_FIELD | None = None
    installment_amount: POSITIVE_MONETARY_FIELD | None = None
    note: OptionalNotNull[NOTE_FIELD] = None

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "installment_count": 12,
                "note": "0% APR over 12 months",
            }
        }
    )
