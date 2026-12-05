import pytest
from fastapi import HTTPException
from sqlalchemy.orm import Session

from backend.app.crud.tag_associations import (
    add_expense_tag,
    add_income_tag,
    add_transfer_tag,
    get_expense_tag,
    get_expense_tags,
    get_income_tag,
    get_income_tags,
    get_transfer_tag,
    get_transfer_tags,
    remove_expense_tag,
    remove_income_tag,
    remove_transfer_tag,
)
from backend.app.crud.tags import create_tag, delete_tag, get_tag, get_tags, update_tag
from backend.app.models import AccountGroup, BankAccount, Expense, Income, IncomeCategory, Shop, Transfer, User
from backend.app.schemas import TagCreate, TagUpdate


@pytest.fixture
def test_setup(session: Session, test_user: User):
    tag = create_tag(session, test_user.id, TagCreate(name="Test Tag"))
    session.commit()
    return tag


def test_tag_crud(session: Session, test_user: User):
    tag_in = TagCreate(name="New Tag", note="Tag Note")
    tag = create_tag(session, test_user.id, tag_in)
    session.commit()

    assert tag.name == "New Tag"
    assert len(get_tags(session, test_user.id)) >= 1

    updated = update_tag(session, test_user.id, tag.id, TagUpdate(name="Updated Tag"))
    session.commit()
    assert updated.name == "Updated Tag"

    delete_tag(session, test_user.id, tag.id)
    session.commit()
    with pytest.raises(HTTPException):
        get_tag(session, test_user.id, tag.id)


def test_tag_associations_crud(session: Session, test_user: User, test_setup):
    tag = test_setup

    # Setup Income
    group = AccountGroup(user_id=test_user.id, name="Tag Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, name="Tag Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(account)
    cat = IncomeCategory(user_id=test_user.id, name="Tag Cat")
    session.add(cat)
    session.flush()
    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=10,
        amount_in_bank_account_currency=10,
    )
    session.add(income)
    session.commit()

    # Income Tag
    add_income_tag(session, test_user.id, income.id, tag.id)
    session.commit()
    assert len(get_income_tags(session, test_user.id, income.id)) == 1
    remove_income_tag(session, test_user.id, income.id, tag.id)
    session.commit()
    assert len(get_income_tags(session, test_user.id, income.id)) == 0

    # Expense Tag
    shop = Shop(user_id=test_user.id, name="Tag Shop")
    session.add(shop)
    session.flush()
    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=test_user.base_currency_id)
    session.add(expense)
    session.commit()

    add_expense_tag(session, test_user.id, expense.id, tag.id)
    session.commit()
    assert len(get_expense_tags(session, test_user.id, expense.id)) == 1
    remove_expense_tag(session, test_user.id, expense.id, tag.id)
    session.commit()

    # Transfer Tag
    acc2 = BankAccount(
        user_id=test_user.id, name="Tag Acc 2", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(acc2)
    session.flush()
    transfer = Transfer(
        user_id=test_user.id,
        from_account_id=account.id,
        to_account_id=acc2.id,
        amount_in_source_currency=5,
        amount_in_destination_currency=5,
    )
    session.add(transfer)
    session.commit()

    add_transfer_tag(session, test_user.id, transfer.id, tag.id)
    session.commit()
    assert len(get_transfer_tags(session, test_user.id, transfer.id)) == 1
    remove_transfer_tag(session, test_user.id, transfer.id, tag.id)
    session.commit()


def test_tag_crud_errors(session: Session, test_user: User, test_setup):
    with pytest.raises(HTTPException) as exc:
        create_tag(session, test_user.id, TagCreate(name="Test Tag"))
    assert exc.value.status_code == 400

    with pytest.raises(HTTPException) as exc:
        update_tag(session, test_user.id, 999, TagUpdate(name="Oops"))
    assert exc.value.status_code == 404

    tag2 = create_tag(session, test_user.id, TagCreate(name="Tag 2"))
    session.commit()
    with pytest.raises(HTTPException) as exc:
        update_tag(session, test_user.id, tag2.id, TagUpdate(name="Test Tag"))
    assert exc.value.status_code == 400


def test_tag_associations_errors(session: Session, test_user: User, test_setup):
    tag = test_setup

    # Test get_*_tag raise_error=True (default)
    with pytest.raises(HTTPException) as exc:
        get_income_tag(session, test_user.id, 999, tag.id)
    assert exc.value.status_code == 404
    assert exc.value.detail == "Tag association not found"

    # Invalid Income
    with pytest.raises(HTTPException) as exc:
        add_income_tag(session, test_user.id, 999, tag.id)
    assert exc.value.status_code == 400

    # Invalid Tag
    group = AccountGroup(user_id=test_user.id, name="Error Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, name="Error Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(account)
    cat = IncomeCategory(user_id=test_user.id, name="Error Cat")
    session.add(cat)
    session.flush()
    income = Income(
        user_id=test_user.id,
        bank_account_id=account.id,
        income_category_id=cat.id,
        transaction_currency_id=test_user.base_currency_id,
        amount_in_transaction_currency=10,
        amount_in_bank_account_currency=10,
    )
    session.add(income)
    session.commit()

    with pytest.raises(HTTPException) as exc:
        add_income_tag(session, test_user.id, income.id, 999)
    assert exc.value.status_code == 400

    # Already associated
    add_income_tag(session, test_user.id, income.id, tag.id)
    session.commit()
    with pytest.raises(HTTPException) as exc:
        add_income_tag(session, test_user.id, income.id, tag.id)
    assert exc.value.status_code == 400

    # Non-existent association removal
    other_tag = create_tag(session, test_user.id, TagCreate(name="Other Tag"))
    session.commit()
    with pytest.raises(HTTPException) as exc:
        remove_income_tag(session, test_user.id, income.id, other_tag.id)
    assert exc.value.status_code == 404
    assert exc.value.detail == "Tag is not associated with this income"

    # Tag Associations List
    assert len(get_income_tags(session, test_user.id, income.id)) == 1

    # Same for Expense and Transfer
    # Expense Tag Association Error Cases
    shop = Shop(user_id=test_user.id, name="Error Shop")
    session.add(shop)
    session.flush()
    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=test_user.base_currency_id)
    session.add(expense)
    session.commit()
    with pytest.raises(HTTPException):
        add_expense_tag(session, test_user.id, 999, tag.id)
    with pytest.raises(HTTPException):
        add_expense_tag(session, test_user.id, expense.id, 999)
    add_expense_tag(session, test_user.id, expense.id, tag.id)
    session.commit()
    with pytest.raises(HTTPException):
        add_expense_tag(session, test_user.id, expense.id, tag.id)
    assert len(get_expense_tags(session, test_user.id, expense.id)) == 1
    with pytest.raises(HTTPException) as exc:
        remove_expense_tag(session, test_user.id, expense.id, other_tag.id)
    assert exc.value.status_code == 404
    assert exc.value.detail == "Tag is not associated with this expense"

    with pytest.raises(HTTPException) as exc:
        get_expense_tag(session, test_user.id, expense.id, other_tag.id)
    assert exc.value.status_code == 404
    assert exc.value.detail == "Tag association not found"

    # Transfer Tag Association Error Cases
    acc1 = BankAccount(
        user_id=test_user.id, name="Error Acc 1", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    acc2 = BankAccount(
        user_id=test_user.id, name="Error Acc 2", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(acc1)
    session.add(acc2)
    session.flush()
    transfer = Transfer(
        user_id=test_user.id,
        from_account_id=acc1.id,
        to_account_id=acc2.id,
        amount_in_source_currency=5,
        amount_in_destination_currency=5,
    )
    session.add(transfer)
    session.commit()
    with pytest.raises(HTTPException):
        add_transfer_tag(session, test_user.id, 999, tag.id)
    with pytest.raises(HTTPException):
        add_transfer_tag(session, test_user.id, transfer.id, 999)
    add_transfer_tag(session, test_user.id, transfer.id, tag.id)
    session.commit()
    with pytest.raises(HTTPException):
        add_transfer_tag(session, test_user.id, transfer.id, tag.id)
    assert len(get_transfer_tags(session, test_user.id, transfer.id)) == 1
    with pytest.raises(HTTPException) as exc:
        remove_transfer_tag(session, test_user.id, transfer.id, other_tag.id)
    assert exc.value.status_code == 404
    assert exc.value.detail == "Tag is not associated with this transfer"

    with pytest.raises(HTTPException) as exc:
        get_transfer_tag(session, test_user.id, transfer.id, other_tag.id)
    assert exc.value.status_code == 404
    assert exc.value.detail == "Tag association not found"
