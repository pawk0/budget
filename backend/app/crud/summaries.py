"""Summaries of the user's money: income against spending per month, spending broken down, and net worth.

They load the rows of the period and add up each row's `amount_in_user_currency`, so that a summary converts every
amount exactly as the row itself shows it. What counts as income, spending or borrowing is what crosses the boundary
of the user's own accounts; see AccountKind.
"""

from collections import defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import ColumnElement, select
from sqlalchemy.orm import Session, aliased, joinedload, selectinload, undefer
from sqlalchemy.sql.base import ExecutableOption

from ..enums import AccountKind, SpendingGroupBy
from ..models.bank_account import BankAccount
from ..models.base import round_money
from ..models.expense import Expense, ExpenseItem, ExpensePaymentSplit
from ..models.income import Income
from ..models.product import Product
from ..models.transfer import Transfer
from ..schemas.summary import (
    Flows,
    MonthFlows,
    MonthlySummary,
    MonthlySummaryQuery,
    NetWorth,
    SpendingGroup,
    SpendingQuery,
    SpendingSummary,
    month_name,
)
from .common import date_criteria

ZERO = Decimal("0.00")


def own_incomes(session: Session, user_id: int, criteria: Iterable[ColumnElement[bool]]) -> Sequence[Income]:
    """The user's incomes into own accounts that match `criteria`."""
    statement = (
        select(Income)
        .join(Income.bank_account)
        .where(Income.user_id == user_id, BankAccount.kind == AccountKind.OWN, *criteria)
        .options(joinedload(Income.user), joinedload(Income.bank_account), joinedload(Income.transaction_currency))
    )
    return session.scalars(statement).all()


def own_payments(
    session: Session,
    user_id: int,
    criteria: Iterable[ColumnElement[bool]],
    options: Iterable[ExecutableOption] = (),
) -> Sequence[ExpensePaymentSplit]:
    """The user's payment splits from own accounts, of the expenses that match `criteria`.

    `options` load more of each split's expense, e.g. its shop.
    """
    statement = (
        select(ExpensePaymentSplit)
        .join(ExpensePaymentSplit.bank_account)
        .join(ExpensePaymentSplit.expense)
        .where(ExpensePaymentSplit.user_id == user_id, BankAccount.kind == AccountKind.OWN, *criteria)
        .options(
            joinedload(ExpensePaymentSplit.user),
            joinedload(ExpensePaymentSplit.bank_account),
            joinedload(ExpensePaymentSplit.expense).joinedload(Expense.transaction_currency),
            *options,
        )
    )
    return session.scalars(statement).all()


@dataclass(frozen=True)
class LoanTransfers:
    installments: Sequence[Transfer]  # own -> loan account: spending
    payouts: Sequence[Transfer]  # loan -> own account: borrowed


def loan_transfers(
    session: Session, user_id: int, criteria: Iterable[ColumnElement[bool]], options: Iterable[ExecutableOption] = ()
) -> LoanTransfers:
    """The user's transfers between an own and a loan account that match `criteria`.

    Transfers between two accounts of one kind don't cross the boundary of the own accounts, so they are left out.
    """
    source, destination = aliased(BankAccount), aliased(BankAccount)
    statement = (
        select(Transfer)
        .join(source, Transfer.from_account_id == source.id)
        .join(destination, Transfer.to_account_id == destination.id)
        .where(Transfer.user_id == user_id, source.kind != destination.kind, *criteria)
        .options(
            joinedload(Transfer.user),
            joinedload(Transfer.from_account).joinedload(BankAccount.currency),
            joinedload(Transfer.to_account),
            *options,
        )
    )
    transfers = session.scalars(statement).all()
    return LoanTransfers(
        installments=[t for t in transfers if t.from_account.kind == AccountKind.OWN],
        payouts=[t for t in transfers if t.from_account.kind == AccountKind.LOAN],
    )


def month_of(moment: datetime) -> int:
    """The `month_index` of a moment, in UTC."""
    moment = moment.astimezone(UTC)
    return moment.year * 12 + moment.month - 1


def start_of_month(index: int) -> datetime:
    """Midnight in UTC at the start of the month with `month_index` `index`."""
    return datetime(index // 12, index % 12 + 1, 1, tzinfo=UTC)


def monthly_summary(session: Session, user_id: int, query: MonthlySummaryQuery) -> MonthlySummary:
    """Income, spending and borrowed money in each month of `query`'s range."""
    months = query.month_indexes()
    start, end = start_of_month(months[0]), start_of_month(months[-1] + 1)

    income: defaultdict[int, Decimal] = defaultdict(lambda: ZERO)
    spending: defaultdict[int, Decimal] = defaultdict(lambda: ZERO)
    borrowed: defaultdict[int, Decimal] = defaultdict(lambda: ZERO)
    for row in own_incomes(session, user_id, [Income.income_date >= start, Income.income_date < end]):
        income[month_of(row.income_date)] += row.amount_in_user_currency
    for split in own_payments(session, user_id, [Expense.expense_date >= start, Expense.expense_date < end]):
        spending[month_of(split.expense.expense_date)] += split.amount_in_user_currency
    transfers = loan_transfers(session, user_id, [Transfer.transfer_date >= start, Transfer.transfer_date < end])
    for transfer in transfers.installments:
        spending[month_of(transfer.transfer_date)] += transfer.amount_in_user_currency
    for transfer in transfers.payouts:
        borrowed[month_of(transfer.transfer_date)] += transfer.amount_in_user_currency

    def flows(income: Decimal, spending: Decimal, borrowed: Decimal) -> dict[str, Decimal]:
        return {"income": income, "spending": spending, "borrowed": borrowed, "net": income - spending}

    return MonthlySummary(
        months=[
            MonthFlows(month=month_name(month), **flows(income[month], spending[month], borrowed[month]))
            for month in months
        ],
        total=Flows(**flows(sum(income.values(), ZERO), sum(spending.values(), ZERO), sum(borrowed.values(), ZERO))),
    )


def spending_summary(session: Session, user_id: int, query: SpendingQuery) -> SpendingSummary:
    """The spending of `query`'s range of days, broken down by its `group_by`; see SpendingSummary."""
    expense = joinedload(ExpensePaymentSplit.expense)
    load_for_group: dict[SpendingGroupBy, ExecutableOption] = {
        SpendingGroupBy.SHOP: expense.joinedload(Expense.shop),
        SpendingGroupBy.TAG: expense.selectinload(Expense.tags),
        SpendingGroupBy.PRODUCT_CATEGORY: expense.selectinload(Expense.expense_items)
        .joinedload(ExpenseItem.product)
        .joinedload(Product.product_category),
    }
    payments = own_payments(
        session, user_id, date_criteria(Expense.expense_date, query), [load_for_group[query.group_by]]
    )
    transfer_options = [selectinload(Transfer.tags)] if query.group_by is SpendingGroupBy.TAG else []
    installments = loan_transfers(
        session, user_id, date_criteria(Transfer.transfer_date, query), transfer_options
    ).installments
    total = sum((split.amount_in_user_currency for split in payments), ZERO) + sum(
        (transfer.amount_in_user_currency for transfer in installments), ZERO
    )

    amounts: defaultdict[int, Decimal] = defaultdict(lambda: ZERO)  # by group id
    names: dict[int, str] = {}
    untagged = ZERO
    if query.group_by is SpendingGroupBy.SHOP:
        for split in payments:
            amounts[split.expense.shop_id] += split.amount_in_user_currency
            names[split.expense.shop_id] = split.expense.shop.name
    elif query.group_by is SpendingGroupBy.TAG:
        tagged = [(split.amount_in_user_currency, split.expense.tags) for split in payments]
        tagged += [(transfer.amount_in_user_currency, transfer.tags) for transfer in installments]
        for amount, tags in tagged:
            if not tags:
                untagged += amount
            for tag in tags:
                amounts[tag.id] += amount
                names[tag.id] = tag.name
    else:
        for split in payments:
            items = split.expense.expense_items
            items_total = sum((item.total_price for item in items), ZERO)
            if not items_total:
                continue  # nothing to share the payment out by: it stays in `other`
            for item in items:
                category = item.product.product_category
                # Each item's share of the payment, unrounded; each category's sum is rounded once below.
                amounts[category.id] += split.amount_in_user_currency * item.total_price / items_total
                names[category.id] = category.name

    groups = sorted(
        (
            SpendingGroup(id=group_id, name=names[group_id], amount=round_money(amount))
            for group_id, amount in amounts.items()
        ),
        key=lambda group: (-group.amount, group.name),
    )
    # Tags overlap, so their `other` is what has none. Otherwise it is what no group took, so that the groups and
    # `other` add up to the total; for product categories that includes the cents lost to rounding the shares.
    other = untagged if query.group_by is SpendingGroupBy.TAG else total - sum((g.amount for g in groups), ZERO)
    return SpendingSummary(group_by=query.group_by, groups=groups, other=other, total=total)


def net_worth(session: Session, user_id: int) -> NetWorth:
    """The balances of the user's accounts that are included in totals, at the latest exchange rates."""
    statement = (
        select(BankAccount)
        .where(BankAccount.user_id == user_id, BankAccount.is_included_in_total)
        .options(joinedload(BankAccount.user), joinedload(BankAccount.currency), undefer(BankAccount.balance))
    )
    totals: defaultdict[str, Decimal] = defaultdict(lambda: ZERO)
    for account in session.scalars(statement):
        totals[account.kind] += account.balance_in_user_currency
    own, loans = totals[AccountKind.OWN], totals[AccountKind.LOAN]
    return NetWorth(total=own + loans, own_accounts=own, loan_accounts=loans)
