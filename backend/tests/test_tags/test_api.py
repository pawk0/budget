import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from backend.app.models import AccountGroup, BankAccount, Expense, Income, IncomeCategory, Shop, Tag, Transfer, User


@pytest.fixture
def test_tag(session: Session, test_user: User):
    tag = Tag(user_id=test_user.id, name="API Tag")
    session.add(tag)
    session.commit()
    session.refresh(tag)
    return tag


def test_tag_api(client: TestClient, test_user: User, test_tag: Tag):
    # Get Tag
    response = client.get(f"/api/tags/{test_tag.id}")
    assert response.status_code == 200

    # List Tags
    response = client.get("/api/tags")
    assert response.status_code == 200
    assert len(response.json()) >= 1

    # Create Tag
    response = client.post("/api/tags", json={"name": "New API Tag"})
    assert response.status_code == 201

    # Update Tag
    response = client.patch(f"/api/tags/{test_tag.id}", json={"name": "Updated API Tag"})
    assert response.status_code == 200

    # Delete Tag
    response = client.delete(f"/api/tags/{test_tag.id}")
    assert response.status_code == 204


def test_tag_associations_api(client: TestClient, session: Session, test_user: User, test_tag: Tag):
    # Setup Income
    group = AccountGroup(user_id=test_user.id, name="Tag API Group")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id, name="Tag API Acc", bank_account_group_id=group.id, currency_id=test_user.base_currency_id
    )
    session.add(account)
    cat = IncomeCategory(user_id=test_user.id, name="Tag API Cat")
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

    # Add Income Tag
    response = client.post(f"/api/incomes/{income.id}/tags/{test_tag.id}")
    assert response.status_code == 201

    # Get Income Tags
    response = client.get(f"/api/incomes/{income.id}/tags")
    assert response.status_code == 200
    assert len(response.json()) == 1

    # Remove Income Tag
    response = client.delete(f"/api/incomes/{income.id}/tags/{test_tag.id}")
    assert response.status_code == 204


def test_expense_tag_api(client: TestClient, session: Session, test_user: User, test_tag: Tag):
    # Setup Expense
    shop = Shop(user_id=test_user.id, name="Tag API Shop")
    session.add(shop)
    session.flush()
    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=test_user.base_currency_id)
    session.add(expense)
    session.commit()

    # Add Expense Tag
    response = client.post(f"/api/expenses/{expense.id}/tags/{test_tag.id}")
    assert response.status_code == 201

    # Get Expense Tags
    response = client.get(f"/api/expenses/{expense.id}/tags")
    assert response.status_code == 200
    assert len(response.json()) == 1

    # Remove Expense Tag
    response = client.delete(f"/api/expenses/{expense.id}/tags/{test_tag.id}")
    assert response.status_code == 204


def test_transfer_tag_api(client: TestClient, session: Session, test_user: User, test_tag: Tag):
    # Setup Transfer
    group = AccountGroup(user_id=test_user.id, name="Tag API Group 2")
    session.add(group)
    session.flush()
    acc1 = BankAccount(
        user_id=test_user.id,
        name="Tag API Acc 1",
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
    )
    acc2 = BankAccount(
        user_id=test_user.id,
        name="Tag API Acc 2",
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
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

    # Add Transfer Tag
    response = client.post(f"/api/transfers/{transfer.id}/tags/{test_tag.id}")
    assert response.status_code == 201

    # Get Transfer Tags
    response = client.get(f"/api/transfers/{transfer.id}/tags")
    assert response.status_code == 200
    assert len(response.json()) == 1

    # Remove Transfer Tag
    response = client.delete(f"/api/transfers/{transfer.id}/tags/{test_tag.id}")
    assert response.status_code == 204


def test_get_tag_assoc_api(client: TestClient, session: Session, test_user: User, test_tag: Tag):
    # Setup Income
    group = AccountGroup(user_id=test_user.id, name="Tag API Group 3")
    session.add(group)
    session.flush()
    account = BankAccount(
        user_id=test_user.id,
        name="Tag API Acc 3",
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
    )
    session.add(account)
    cat = IncomeCategory(user_id=test_user.id, name="Tag API Cat 3")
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

    # Add Tag
    client.post(f"/api/incomes/{income.id}/tags/{test_tag.id}")

    # Get specific association
    # The API for get_income_tag uses tag_assoc_id, which is actually tag_id in the implementation?
    # No, it's tag_assoc_id: int. In CRUD: get_income_tag(session, user_id, income_id, tag_id).
    # It seems tag_assoc_id is used as tag_id.
    response = client.get(f"/api/incomes/{income.id}/tags/{test_tag.id}")
    assert response.status_code == 200

    # Test Expense association get
    shop = Shop(user_id=test_user.id, name="Tag API Shop 2")
    session.add(shop)
    session.flush()
    expense = Expense(user_id=test_user.id, shop_id=shop.id, transaction_currency_id=test_user.base_currency_id)
    session.add(expense)
    session.commit()
    client.post(f"/api/expenses/{expense.id}/tags/{test_tag.id}")
    response = client.get(f"/api/expenses/{expense.id}/tags/{test_tag.id}")
    assert response.status_code == 200

    # Test Transfer association get
    acc2 = BankAccount(
        user_id=test_user.id,
        name="Tag API Acc 4",
        bank_account_group_id=group.id,
        currency_id=test_user.base_currency_id,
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
    client.post(f"/api/transfers/{transfer.id}/tags/{test_tag.id}")
    response = client.get(f"/api/transfers/{transfer.id}/tags/{test_tag.id}")
    assert response.status_code == 200
