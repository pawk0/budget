from pydantic import ConfigDict

from . import MONETARY_FIELD, NOTE_FIELD, UTC_DATETIME_FIELD, BaseSchema, BaseUpdateSchema, OptionalNotNull


class IncomeBase(BaseSchema):
    bank_account_id: int
    income_category_id: int
    transaction_currency_id: int
    liability_id: int | None = None
    amount_in_transaction_currency: MONETARY_FIELD
    amount_in_bank_account_currency: MONETARY_FIELD
    income_date: UTC_DATETIME_FIELD
    note: NOTE_FIELD = ""


class IncomeCreate(IncomeBase):
    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "bank_account_id": 1,
                "income_category_id": 1,
                "transaction_currency_id": 1,
                "amount_in_transaction_currency": "5000.00",
                "amount_in_bank_account_currency": "5000.00",
                "income_date": "2024-02-16T10:00:00Z",
                "note": "Monthly salary for February",
            }
        }
    )


class IncomeResponse(IncomeBase):
    id: int
    user_id: int
    amount_in_user_currency: MONETARY_FIELD
    tag_ids: list[int]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "id": 1,
                "user_id": 1,
                "bank_account_id": 1,
                "income_category_id": 1,
                "transaction_currency_id": 1,
                "amount_in_transaction_currency": "5000.00",
                "amount_in_user_currency": "5000.00",
                "amount_in_bank_account_currency": "5000.00",
                "income_date": "2024-02-16T10:00:00Z",
                "note": "Monthly salary for February",
                "tag_ids": [1, 2, 3],
            }
        }
    )


class IncomeUpdate(BaseUpdateSchema):
    bank_account_id: OptionalNotNull[int]
    income_category_id: OptionalNotNull[int]
    transaction_currency_id: OptionalNotNull[int]
    liability_id: int | None = None
    amount_in_transaction_currency: OptionalNotNull[MONETARY_FIELD]
    amount_in_bank_account_currency: OptionalNotNull[MONETARY_FIELD]
    income_date: OptionalNotNull[UTC_DATETIME_FIELD]
    note: OptionalNotNull[NOTE_FIELD]

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "amount_in_transaction_currency": "5500.00",
                "amount_in_user_currency": "5500.00",
                "amount_in_bank_account_currency": "5500.00",
                "note": "Updated salary amount for February",
            }
        }
    )
