"""Enumerations shared by the models and the schemas."""

from enum import StrEnum


class RateSource(StrEnum):
    """Where an exchange rate comes from; see ExchangeRate."""

    MANUAL = "manual"  # Entered by the user
    DERIVED = "derived"  # Computed from other rates when the user changed their base currency


class AccountKind(StrEnum):
    """Whether an account holds the user's own money or tracks what they owe on a loan.

    OWN: checking, savings, cash, credit cards.
    LOAN: one per loan or installment purchase, usually with a `Liability` holding its terms. Its balance, negative
    while something is owed, is the amount owed. What the lender pays or charges (a financed purchase, a cash payout,
    interest, fees) is an expense split paid from it or a transfer out of it; an installment is a transfer into it.

    A summary of a period counts what crosses the boundary of the OWN accounts. An installment (OWN -> LOAN transfer)
    is spending in the month it is paid, and a loan payout (LOAN -> OWN transfer) is money borrowed. A purchase paid
    from a LOAN account is not counted when it is made: its installments are. Transfers between OWN accounts are not
    counted.
    """

    OWN = "own"
    LOAN = "loan"


class SortOrder(StrEnum):
    """The order of a list: ascending or descending."""

    ASC = "asc"
    DESC = "desc"


class SpendingGroupBy(StrEnum):
    """What a spending summary breaks spending down by."""

    SHOP = "shop"
    TAG = "tag"
    PRODUCT_CATEGORY = "product_category"


class HistoryEntryKind(StrEnum):
    """What moved money into or out of an account, in its history."""

    INCOME = "income"
    EXPENSE = "expense"  # a payment split of the expense, paid from the account
    TRANSFER_IN = "transfer_in"
    TRANSFER_OUT = "transfer_out"
