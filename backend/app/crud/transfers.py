from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, selectinload

from ..exceptions import InvalidInputError
from ..models.bank_account import BankAccount
from ..models.transfer import Transfer
from ..schemas.transfer import TransferCreate, TransferListQuery, TransferPage, TransferUpdate
from .common import (
    apply_update,
    get_owned,
    is_updating,
    list_transactions,
    require_amount_on_currency_change,
    require_ref,
    updated_value,
)
from .tag_associations import owned_tags


def get_transfer(session: Session, user_id: int, transfer_id: int) -> Transfer:
    """Get a specific transfer by ID for a user."""
    return get_owned(session, Transfer, user_id, transfer_id, "Transfer not found")


def get_transfers(session: Session, user_id: int, query: TransferListQuery) -> TransferPage:
    """A page of the user's transfers that match `query`."""
    criteria = []
    if query.bank_account_id is not None:
        account_id = query.bank_account_id
        criteria.append(or_(Transfer.from_account_id == account_id, Transfer.to_account_id == account_id))
    return list_transactions(
        session,
        Transfer,
        TransferPage,
        user_id,
        Transfer.transfer_date,
        query,
        criteria,
        # Eager-load what the response's computed fields read, to avoid one query per row (N+1).
        options=(
            joinedload(Transfer.user),
            joinedload(Transfer.from_account).joinedload(BankAccount.currency),
            joinedload(Transfer.to_account).joinedload(BankAccount.currency),
            selectinload(Transfer.tags),
        ),
    )


def validate_transfer_accounts(
    session: Session, user_id: int, from_account_id: int, to_account_id: int
) -> tuple[BankAccount, BankAccount]:
    """Validate source and destination bank accounts belong to user."""
    from_account = require_ref(session, BankAccount, user_id, from_account_id, "source bank account")
    to_account = require_ref(session, BankAccount, user_id, to_account_id, "destination bank account")

    if from_account_id == to_account_id:
        raise InvalidInputError("Source and destination accounts must be different")

    return from_account, to_account


def create_transfer(session: Session, user_id: int, transfer: TransferCreate) -> Transfer:
    """Add a new transfer with its tags, for the caller to commit together; checks every reference first."""
    validate_transfer_accounts(session, user_id, transfer.from_account_id, transfer.to_account_id)
    tags = owned_tags(session, user_id, transfer.tag_ids)

    db_transfer = Transfer(user_id=user_id, **transfer.model_dump(exclude={"tag_ids"}), tags=tags)
    session.add(db_transfer)
    return db_transfer


def update_transfer(session: Session, user_id: int, transfer_id: int, transfer_update: TransferUpdate) -> Transfer:
    """Update a transfer, replacing its tags if the update sends `tag_ids`; checks every reference first."""
    db_transfer = get_transfer(session, user_id, transfer_id)

    if is_updating(transfer_update, "from_account_id", "to_account_id"):
        from_account, to_account = validate_transfer_accounts(
            session,
            user_id,
            updated_value(transfer_update, db_transfer, "from_account_id"),
            updated_value(transfer_update, db_transfer, "to_account_id"),
        )
        require_amount_on_currency_change(
            transfer_update,
            db_transfer.from_account.currency_id,
            from_account.currency_id,
            "amount_in_source_currency",
            "the source account",
        )
        require_amount_on_currency_change(
            transfer_update,
            db_transfer.to_account.currency_id,
            to_account.currency_id,
            "amount_in_destination_currency",
            "the destination account",
        )

    if transfer_update.tag_ids is not None:
        db_transfer.tags = owned_tags(session, user_id, transfer_update.tag_ids)
    apply_update(db_transfer, transfer_update.model_dump(exclude_unset=True, exclude={"tag_ids"}))
    return db_transfer


def delete_transfer(session: Session, user_id: int, transfer_id: int) -> None:
    """Delete a transfer.

    This will automatically delete all associated transfer tags via cascade.
    """
    db_transfer = get_transfer(session, user_id, transfer_id)
    session.delete(db_transfer)
