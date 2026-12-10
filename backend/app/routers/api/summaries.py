from typing import Annotated

from fastapi import APIRouter, Query

from ...crud import summaries as summary_crud
from ...dependencies import SessionDep, UserIdDep
from ...schemas.summary import MonthlySummary, MonthlySummaryQuery, NetWorth, SpendingQuery, SpendingSummary

router = APIRouter(prefix="/summaries", tags=["summaries"])


@router.get("/monthly", response_model=MonthlySummary)
def get_monthly_summary(query: Annotated[MonthlySummaryQuery, Query()], user_id: UserIdDep, session: SessionDep):
    """Income, spending and borrowed money per month, in the base currency.

    Counts what crosses the boundary of the user's own accounts: money moved between two own accounts is neither
    income nor spending, a purchase paid from a loan account counts through its installments, and a loan payout is
    borrowed, not earned.
    """
    return summary_crud.monthly_summary(session, user_id, query)


@router.get("/spending", response_model=SpendingSummary)
def get_spending_summary(query: Annotated[SpendingQuery, Query()], user_id: UserIdDep, session: SessionDep):
    """Spending over a range of days, broken down by shop, tag or product category, in the base currency.

    The total is the monthly summary's spending over the same days; the response schema says how each breakdown
    shares it out.
    """
    return summary_crud.spending_summary(session, user_id, query)


@router.get("/net-worth", response_model=NetWorth)
def get_net_worth(user_id: UserIdDep, session: SessionDep):
    """What the user holds minus what they owe, over the accounts included in totals, in the base currency."""
    return summary_crud.net_worth(session, user_id)
