import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.bank_accounts import (
    create_bank_account,
    delete_bank_account,
    get_bank_account,
    get_bank_accounts,
    update_bank_account,
)
from backend.app.models import AccountGroup, Expense, ExpensePaymentSplit, Income, Shop, Transfer, User
from backend.app.schemas import BankAccountCreate, BankAccountUpdate


@pytest.fixture
def test_group(session: Session, test_user: User):
    group = AccountGroup(user_id=test_user.id, name="Test Group")
    session.add(group)
    session.commit()
    session.refresh(group)
    return group


def test_create_bank_account_crud(session: Session, test_user: User, test_group: AccountGroup):
    account_in = BankAccountCreate(
        name="Test Account", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
    )
    account = create_bank_account(session, test_user.id, account_in)
    session.commit()
    session.refresh(account)

    assert account.name == "Test Account"
    assert account.bank_account_group_id == test_group.id
    assert account.user_id == test_user.id


def test_create_bank_account_invalid_group_crud(session: Session, test_user: User):
    account_in = BankAccountCreate(
        name="Invalid Group Account", bank_account_group_id=999, currency_id=test_user.base_currency_id
    )
    with pytest.raises(HTTPException) as exc:
        create_bank_account(session, test_user.id, account_in)
    assert exc.value.status_code == 400
    assert "Invalid account group" in exc.value.detail


def test_create_bank_account_invalid_currency_crud(session: Session, test_user: User, test_group: AccountGroup):
    account_in = BankAccountCreate(
        name="Invalid Currency Account", bank_account_group_id=test_group.id, currency_id=999
    )
    with pytest.raises(HTTPException) as exc:
        create_bank_account(session, test_user.id, account_in)
    assert exc.value.status_code == 400
    assert "Invalid currency" in exc.value.detail


def test_create_duplicate_bank_account_crud(session: Session, test_user: User, test_group: AccountGroup):
    account_in = BankAccountCreate(
        name="Duplicate Account", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
    )
    create_bank_account(session, test_user.id, account_in)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        create_bank_account(session, test_user.id, account_in)
    assert exc.value.status_code == 400


def test_get_bank_account_crud(session: Session, test_user: User, test_group: AccountGroup):
    account_in = BankAccountCreate(
        name="Get Account", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
    )
    account = create_bank_account(session, test_user.id, account_in)
    session.commit()

    fetched = get_bank_account(session, test_user.id, account.id)
    assert fetched.id == account.id


def test_get_bank_accounts_crud(session: Session, test_user: User, test_group: AccountGroup):
    create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(name="Acc 1", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id),
    )
    create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(name="Acc 2", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id),
    )
    session.commit()

    accounts = get_bank_accounts(session, test_user.id)
    assert len(accounts) == 2


def test_update_bank_account_crud(session: Session, test_user: User, test_group: AccountGroup):
    account = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(name="Old Name", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id),
    )
    session.commit()

    update_in = BankAccountUpdate(name="New Name")
    updated = update_bank_account(session, test_user.id, account.id, update_in)
    session.commit()
    assert updated.name == "New Name"


def test_update_bank_account_duplicate_name_crud(session: Session, test_user: User, test_group: AccountGroup):
    create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(
            name="Account 1", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
        ),
    )
    account2 = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(
            name="Account 2", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
        ),
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_bank_account(session, test_user.id, account2.id, BankAccountUpdate(name="Account 1"))
    assert exc.value.status_code == 400


def test_update_bank_account_validate_data_crud(session: Session, test_user: User, test_group: AccountGroup):
    account = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(
            name="Update Data", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
        ),
    )
    session.commit()

    with pytest.raises(HTTPException) as exc:
        update_bank_account(session, test_user.id, account.id, BankAccountUpdate(bank_account_group_id=999))
    assert exc.value.status_code == 400


def test_delete_bank_account_crud(session: Session, test_user: User, test_group: AccountGroup):
    account = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(
            name="Delete Me", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
        ),
    )
    session.commit()

    delete_bank_account(session, test_user.id, account.id)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        get_bank_account(session, test_user.id, account.id)
    assert exc.value.status_code == 404


def test_delete_bank_account_with_income_crud(session: Session, test_user: User, test_group: AccountGroup):
    account = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(
            name="Has Income", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
        ),
    )
    session.commit()

    from backend.app.models import IncomeCategory

    cat = IncomeCategory(user_id=test_user.id, name="Cat")
    session.add(cat)
    session.flush()

    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=100,
        amount_in_bank_account_currency=100,
    )
    session.add(income)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_bank_account(session, test_user.id, account.id)
    assert "income transactions" in exc.value.detail


def test_delete_bank_account_with_transfer_crud(session: Session, test_user: User, test_group: AccountGroup):
    acc1 = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(name="Acc 1", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id),
    )
    acc2 = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(name="Acc 2", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id),
    )
    session.commit()

    transfer = Transfer(
        user_id=test_user.id,
        from_account_id=acc1.id,
        to_account_id=acc2.id,
        amount_in_source_currency=50,
        amount_in_destination_currency=50,
    )
    session.add(transfer)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_bank_account(session, test_user.id, acc1.id)
    assert "transfer transactions" in exc.value.detail


def test_delete_bank_account_with_expense_crud(session: Session, test_user: User, test_group: AccountGroup):
    account = create_bank_account(
        session,
        test_user.id,
        BankAccountCreate(
            name="Has Expense", bank_account_group_id=test_group.id, currency_id=test_user.base_currency_id
        ),
    )
    session.commit()

    shop = Shop(user_id=test_user.id, name="Shop")
    session.add(shop)
    session.flush()

    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=test_user.base_currency_id)
    session.add(expense)
    session.flush()

    split = ExpensePaymentSplit(
        user_id=test_user.id,
        expense_id=expense.id,
        bank_account_id=account.id,
        amount_in_transaction_currency=10,
        amount_in_bank_account_currency=10,
    )
    session.add(split)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        delete_bank_account(session, test_user.id, account.id)
    assert "expense transactions" in exc.value.detail
