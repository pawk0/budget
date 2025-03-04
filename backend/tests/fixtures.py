from typing import Sequence

import pytest
from sqlmodel import Session, select
from decimal import Decimal

from backend.app.models import *
from backend.app.security import get_password_hash
from backend.app.utils import utcnow


# todo flush/commit/refresh
# todo select vs user.relationship
@pytest.fixture
def test_user_factory(session: Session):
    unique_counter = 0

    def get_unique_counter():
        nonlocal unique_counter
        unique_counter += 1
        return unique_counter

    def create_user(
            *,
            with_product_category=False,
            with_product=False,
            with_shop=False,
            with_account_group=False,
            with_bank_account=False,
            with_income_category=False,
            with_income=False,
            with_income_tag=False,
            with_transfer=False,
            with_transfer_tag=False,
            with_expense=False,
            with_expense_payment_split=False,
            with_expense_item=False,
            with_expense_tag=False,
            with_tag=False,
    ):
        # Create user and default currency
        user = User(
            login="testuser",
            password_hash=get_password_hash("testpass123"),
        )
        session.add(user)
        session.flush()  # Assign user.id without committing

        # Create default currency (PLN) for the user
        default_currency = Currency(
            user_id=user.id,
            name="Polski Złoty",
            iso_code="PLN",
            exchange_rate=Decimal("1.0"),
            is_custom=False,
        )
        session.add(default_currency)
        user.base_currency = default_currency
        session.flush()

        # Helper function to get or create AccountGroup
        def get_or_create_account_group() -> AccountGroup:
            query = select(AccountGroup).where(AccountGroup.user_id == user.id)
            a_group: AccountGroup | None = session.exec(query).first()

            if not a_group:
                a_group = AccountGroup(user_id=user.id, name="Test Account Group", note="Test Account Group Note")
                session.add(a_group)
                session.flush()
            return a_group

        def get_or_create_bank_account(check_existing=True) -> BankAccount:
            query = select(BankAccount).where(BankAccount.user_id == user.id)
            b_account: BankAccount | None = session.exec(query).first()

            if b_account is None or check_existing == False:
                b_account = BankAccount(
                    user_id=user.id,
                    bank_account_group_id=get_or_create_account_group().id,
                    currency_id=user.base_currency.id,
                    name="Test Bank Account" if check_existing else f"Test Bank Account{get_unique_counter()}",
                    note="Test account note",
                    is_included_in_total=True,
                    is_visible=True
                )
                session.add(b_account)
                session.flush()
            return b_account

        def get_or_create_product_category() -> ProductCategory:
            query = select(ProductCategory).where(ProductCategory.user_id == user.id)
            p_category: ProductCategory | None = session.exec(query).first()

            if not p_category:
                p_category = ProductCategory(user_id=user.id, name="Test Category", note="Test Product Category Note")
                session.add(p_category)
                session.flush()

            return p_category

        def get_or_create_product() -> Product:
            query = select(Product).where(Product.user_id == user.id)
            p: Product | None = session.exec(query).first()

            if not p:
                p = Product(
                    user_id=user.id,
                    name="Test Product",
                    product_category_id=get_or_create_product_category().id,
                    package_size=Decimal("1.0"),
                    unit="kg",
                    note="Test product note"
                )
                session.add(p)
                session.flush()
            return p

        def get_or_create_shop() -> Shop:
            query = select(Shop).where(Shop.user_id == user.id)
            s: Shop | None = session.exec(query).first()

            if not s:
                s = Shop(user_id=user.id, name="Test Shop", note="Test shop note")
                session.add(s)
                session.flush()
            return s

        def get_or_create_income_category() -> IncomeCategory:
            query = select(IncomeCategory).where(IncomeCategory.user_id == user.id)
            ic: IncomeCategory | None = session.exec(query).first()

            if not ic:
                ic = IncomeCategory(user_id=user.id, name="Test Income Category", note="Test Income Category Note")
                session.add(ic)
                session.flush()
            return ic

        def get_or_create_income() -> Income:
            query = select(Income).where(Income.user_id == user.id)
            inc: Income | None = session.exec(query).first()

            if not inc:
                inc = Income(
                    user_id=user.id,
                    bank_account_id=get_or_create_bank_account().id,
                    income_category_id=get_or_create_income_category().id,
                    transaction_currency_id=user.base_currency.id,
                    amount_in_transaction_currency=Decimal("100.00"),
                    amount_in_bank_account_currency=Decimal("100.00"),
                    income_date=utcnow(),
                    note="Test income note"
                )
                session.add(inc)
                session.flush()
            return inc

        def get_or_create_transfer() -> Transfer:
            query = select(Transfer).where(Transfer.user_id == user.id)
            tr: Transfer | None = session.exec(query).first()

            if not tr:
                b_accounts_query = select(BankAccount).where(BankAccount.user_id == user.id)

                # Ensure at least two BankAccounts exist
                while len(session.exec(b_accounts_query).all()) < 2:
                    get_or_create_bank_account(check_existing=False)

                accounts: Sequence[BankAccount] = session.exec(b_accounts_query).all()

                tr = Transfer(
                    user_id=user.id,
                    from_account_id=accounts[0].id,
                    to_account_id=accounts[1].id,
                    amount_in_source_currency=Decimal("50.00"),
                    amount_in_destination_currency=Decimal("50.00"),
                    transfer_date=utcnow(),
                    note="Test transfer note"
                )
                session.add(tr)
                session.flush()
            return tr

        def get_or_create_expense() -> Expense:
            query = select(Expense).where(Expense.user_id == user.id)
            e: Expense | None = session.exec(query).first()

            if not e:
                e = Expense(
                    user_id=user.id,
                    shop_id=get_or_create_shop().id,
                    transaction_currency_id=user.base_currency.id,
                    expense_date=utcnow(),
                    note="Test expense note"
                )
                session.add(e)
                session.flush()
            return e

        def get_or_create_expense_payment_split() -> ExpensePaymentSplit:
            query = select(ExpensePaymentSplit).where(ExpensePaymentSplit.user_id == user.id)
            eps: ExpensePaymentSplit | None = session.exec(query).first()

            if not eps:
                eps = ExpensePaymentSplit(
                    user_id=user.id,
                    expense_id=get_or_create_expense().id,
                    bank_account_id=get_or_create_bank_account().id,
                    amount_in_transaction_currency=Decimal("20.00"),
                    amount_in_bank_account_currency=Decimal("20.00")
                )
                session.add(eps)
                session.flush()
            return eps

        def get_or_create_expense_item() -> ExpenseItem:
            query = select(ExpenseItem).where(ExpenseItem.user_id == user.id)
            e_i: ExpenseItem | None = session.exec(query).first()

            if not e_i:
                e_i = ExpenseItem(
                    user_id=user.id,
                    expense_id=get_or_create_expense().id,
                    product_id=get_or_create_product().id,
                    quantity=Decimal("2"),
                    unit_price=Decimal("10.00"),
                    total_price=Decimal("20.00")
                )
                session.add(e_i)
                session.flush()
            return e_i

        def get_or_create_tag() -> Tag:
            query = select(Tag).where(Tag.user_id == user.id)
            t: Tag | None = session.exec(query).first()

            if not t:
                t = Tag(user_id=user.id, name="Test Tag", note="Test tag note")
                session.add(t)
                session.flush()
            return t

        def get_or_create_income_tag() -> IncomeTag:
            query = select(IncomeTag).where(IncomeTag.user_id == user.id)
            i_t: IncomeTag | None = session.exec(query).first()

            if not i_t:
                i_t = IncomeTag(
                    user_id=user.id,
                    income_id=get_or_create_income().id,
                    tag_id=get_or_create_tag().id,
                    tagged_at=utcnow()
                )
                session.add(i_t)
                session.flush()
            return i_t

        def get_or_create_transfer_tag() -> TransferTag:
            query = select(TransferTag).where(TransferTag.user_id == user.id)
            t_t: TransferTag | None = session.exec(query).first()

            if not t_t:
                t_t = TransferTag(
                    user_id=user.id,
                    transfer_id=get_or_create_transfer().id,
                    tag_id=get_or_create_tag().id,
                    tagged_at=utcnow()
                )
                session.add(t_t)
                session.flush()
            return t_t

        def get_or_create_expense_tag() -> ExpenseTag:
            query = select(ExpenseTag).where(ExpenseTag.user_id == user.id)
            e_t: ExpenseTag | None = session.exec(query).first()

            if not e_t:
                e_t = ExpenseTag(
                    user_id=user.id,
                    expense_id=get_or_create_expense().id,
                    tag_id=get_or_create_tag().id,
                    tagged_at=utcnow()
                )
                session.add(e_t)
                session.flush()
            return e_t

        if with_product_category:
            get_or_create_product_category()

        if with_product:
            get_or_create_product()

        if with_shop:
            get_or_create_shop()

        if with_account_group:
            get_or_create_account_group()

        if with_bank_account:
            get_or_create_bank_account()

        if with_income_category:
            get_or_create_income_category()

        if with_income:
            get_or_create_income()

        if with_transfer:
            get_or_create_transfer()

        if with_expense:
            get_or_create_expense()

        if with_expense_payment_split:
            get_or_create_expense_payment_split()

        if with_expense_item:
            get_or_create_expense_item()

        if with_tag:
            get_or_create_tag()

        if with_income_tag:
            get_or_create_income_tag()

        if with_transfer_tag:
            get_or_create_transfer_tag()

        if with_expense_tag:
            get_or_create_expense_tag()

        session.commit()
        return user

    return create_user
