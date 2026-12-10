from collections.abc import Sequence

from fastapi import APIRouter, status
from sqlalchemy import select

from ...crud import currencies as currency_crud
from ...dependencies import SessionDep, UserIdDep
from ...models.currency import Currency
from ...schemas.currency import (
    CurrencyBulkRateUpdate,
    CurrencyCreate,
    CurrencyResponse,
    CurrencyUpdate,
    ExchangeRateResponse,
)
from ...utils import commit, commit_and_refresh
from .errors import error_response

router = APIRouter(prefix="/currencies", tags=["currencies"])


@router.post("/update-rates", response_model=list[CurrencyResponse])
def update_currency_rates(
    bulk_update: CurrencyBulkRateUpdate,
    user_id: UserIdDep,
    session: SessionDep,
) -> Sequence[Currency]:
    """Record exchange rates for multiple currencies, excluding base and custom ones."""
    updated_currencies = currency_crud.update_currency_rates(session, user_id, bulk_update)
    # Read the ids before committing: the commit expires the objects, and touching each one would reload it with
    # its own query. Reload them all in one query instead.
    updated_ids = [c.id for c in updated_currencies]
    commit(session)

    if not updated_ids:
        return []
    return session.scalars(select(Currency).where(Currency.id.in_(updated_ids))).all()


@router.get("/{currency_id}", response_model=CurrencyResponse)
def get_currency(currency_id: int, user_id: UserIdDep, session: SessionDep):
    """Get a specific currency by ID."""
    return currency_crud.get_currency(session, user_id, currency_id)


@router.get("/{currency_id}/rates", response_model=list[ExchangeRateResponse])
def get_currency_rates(currency_id: int, user_id: UserIdDep, session: SessionDep):
    """A currency's exchange rate history in the base currency, oldest first. Each rate applies until the next."""
    return currency_crud.get_rate_history(session, user_id, currency_id)


@router.get("", response_model=list[CurrencyResponse])
def get_currencies(user_id: UserIdDep, session: SessionDep):
    """Get all currencies for the current user."""
    return currency_crud.get_currencies(session, user_id)


@router.post("", response_model=CurrencyResponse, status_code=status.HTTP_201_CREATED)
def create_currency(currency: CurrencyCreate, user_id: UserIdDep, session: SessionDep):
    """Create a new currency."""
    db_item = currency_crud.create_currency(session, user_id, currency)
    return commit_and_refresh(session, db_item)


@router.patch("/{currency_id}", response_model=CurrencyResponse)
def update_currency(
    currency_id: int,
    currency_update: CurrencyUpdate,
    user_id: UserIdDep,
    session: SessionDep,
):
    """Update a currency."""
    db_item = currency_crud.update_currency(session, user_id, currency_id, currency_update)
    return commit_and_refresh(session, db_item)


@router.delete(
    "/{currency_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={400: error_response("The base currency, or still in use, so it cannot be deleted")},
)
def delete_currency(currency_id: int, user_id: UserIdDep, session: SessionDep):
    """Delete a currency."""
    currency_crud.delete_currency(session, user_id, currency_id)
    commit(session)
