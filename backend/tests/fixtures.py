from typing import Sequence

import pytest
from sqlmodel import Session, select
from decimal import Decimal

from backend.app.models import *
from backend.app.security import get_password_hash
from backend.app.utils import utcnow


@pytest.fixture
def test_user_factory(session: Session):
    unique_counter = 0

    def get_unique_counter():
        nonlocal unique_counter
        unique_counter += 1
        return unique_counter

    def create_user(
            *,
            with_nonbase_currency=True,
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
            login="testuserfactory",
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

        if with_nonbase_currency:
            nonbase_currency = Currency(
                user_id=user.id,
                name="Euro",
                iso_code="EUR",
                exchange_rate=Decimal("4.15"),
                is_custom=False,
            )
            session.add(nonbase_currency)
            session.flush()
            session.refresh(nonbase_currency)

        # Helper function to get or create AccountGroup
        def get_or_create_account_group() -> AccountGroup:
            query = select(AccountGroup).where(AccountGroup.user_id == user.id)
            account_group: AccountGroup | None = session.exec(query).first()

            if not account_group:
                account_group = AccountGroup(
                    user_id=user.id, name="Test Factory Account Group", note="Test Account Group Note"
                )
                session.add(account_group)
                session.flush()
            return account_group

        def get_or_create_bank_account(check_existing=True) -> BankAccount:
            query = select(BankAccount).where(BankAccount.user_id == user.id)
            bank_account: BankAccount | None = session.exec(query).first()

            if bank_account is None or check_existing == False:
                bank_account = BankAccount(
                    user_id=user.id,
                    bank_account_group_id=get_or_create_account_group().id,
                    currency_id=nonbase_currency.id if with_nonbase_currency else user.base_currency.id,
                    name="Test Factory Bank Account" if check_existing else f"Test Factory Bank Account{get_unique_counter()}",
                    note="Test account note",
                    is_included_in_total=True,
                    is_visible=True
                )
                session.add(bank_account)
                session.flush()
            return bank_account

        def get_or_create_product_category() -> ProductCategory:
            query = select(ProductCategory).where(ProductCategory.user_id == user.id)
            product_category: ProductCategory | None = session.exec(query).first()

            if not product_category:
                product_category = ProductCategory(user_id=user.id, name="Test Factory Product Category",
                                                   note="Test Product Category Note")
                session.add(product_category)
                session.flush()

            return product_category

        def get_or_create_product() -> Product:
            query = select(Product).where(Product.user_id == user.id)
            product: Product | None = session.exec(query).first()

            if not product:
                product = Product(
                    user_id=user.id,
                    name="Test Factory Product",
                    product_category_id=get_or_create_product_category().id,
                    package_size=Decimal("1.0"),
                    unit="kg",
                    note="Test product note"
                )
                session.add(product)
                session.flush()
            return product

        def get_or_create_shop() -> Shop:
            query = select(Shop).where(Shop.user_id == user.id)
            shop: Shop | None = session.exec(query).first()

            if not shop:
                shop = Shop(user_id=user.id, name="Test Factory Shop", note="Test Factory shop note")
                session.add(shop)
                session.flush()
            return shop

        def get_or_create_income_category() -> IncomeCategory:
            query = select(IncomeCategory).where(IncomeCategory.user_id == user.id)
            income_category: IncomeCategory | None = session.exec(query).first()

            if not income_category:
                income_category = IncomeCategory(user_id=user.id, name="Test Factory Income Category",
                                                 note="Test Income Category Note")
                session.add(income_category)
                session.flush()
            return income_category

        def get_or_create_income() -> Income:
            query = select(Income).where(Income.user_id == user.id)
            income: Income | None = session.exec(query).first()

            if not income:
                income = Income(
                    user_id=user.id,
                    bank_account_id=get_or_create_bank_account().id,
                    income_category_id=get_or_create_income_category().id,
                    transaction_currency_id=nonbase_currency.id if with_nonbase_currency else user.base_currency.id,
                    amount_in_transaction_currency=Decimal("100.00"),
                    amount_in_bank_account_currency=Decimal("100.00"),
                    income_date=utcnow(),
                    note="Test income note"
                )
                session.add(income)
                session.flush()
            return income

        def get_or_create_transfer() -> Transfer:
            query = select(Transfer).where(Transfer.user_id == user.id)
            transfer: Transfer | None = session.exec(query).first()

            if not transfer:
                bank_accounts_query = select(BankAccount).where(BankAccount.user_id == user.id)

                # Ensure at least two BankAccounts exist
                while len(session.exec(bank_accounts_query).all()) < 2:
                    get_or_create_bank_account(check_existing=False)

                accounts: Sequence[BankAccount] = session.exec(bank_accounts_query).all()

                account_1 = accounts[0]
                account_2 = accounts[1]

                transfer = Transfer(
                    user_id=user.id,
                    from_account_id=account_1.id,
                    to_account_id=account_2.id,
                    amount_in_source_currency=Decimal("50.00"),
                    amount_in_destination_currency=Decimal("50.00"),
                    transfer_date=utcnow(),
                    note="Test transfer note"
                )
                session.add(transfer)
                session.flush()
            return transfer

        def get_or_create_expense() -> Expense:
            query = select(Expense).where(Expense.user_id == user.id)
            expense: Expense | None = session.exec(query).first()

            if not expense:
                expense = Expense(
                    user_id=user.id,
                    shop_id=get_or_create_shop().id,
                    transaction_currency_id=nonbase_currency.id if with_nonbase_currency else user.base_currency.id,
                    expense_date=utcnow(),
                    note="Test expense note"
                )
                session.add(expense)
                session.flush()
            return expense

        def get_or_create_expense_payment_split() -> ExpensePaymentSplit:
            query = select(ExpensePaymentSplit).where(ExpensePaymentSplit.user_id == user.id)
            ep_split: ExpensePaymentSplit | None = session.exec(query).first()

            if not ep_split:
                ep_split = ExpensePaymentSplit(
                    user_id=user.id,
                    expense_id=get_or_create_expense().id,
                    bank_account_id=get_or_create_bank_account().id,
                    amount_in_transaction_currency=Decimal("20.00"),
                    amount_in_bank_account_currency=Decimal("20.00")
                )
                session.add(ep_split)
                session.flush()
            return ep_split

        def get_or_create_expense_item() -> ExpenseItem:
            query = select(ExpenseItem).where(ExpenseItem.user_id == user.id)
            expense_item: ExpenseItem | None = session.exec(query).first()

            if not expense_item:
                expense_item = ExpenseItem(
                    user_id=user.id,
                    expense_id=get_or_create_expense().id,
                    product_id=get_or_create_product().id,
                    quantity=Decimal("2"),
                    unit_price=Decimal("10.00"),
                    total_price=Decimal("20.00")
                )
                session.add(expense_item)
                session.flush()
            return expense_item

        def get_or_create_tag() -> Tag:
            query = select(Tag).where(Tag.user_id == user.id)
            tag: Tag | None = session.exec(query).first()

            if not tag:
                tag = Tag(user_id=user.id, name="Test Factory Tag", note="Test tag note")
                session.add(tag)
                session.flush()
            return tag

        def get_or_create_income_tag() -> IncomeTag:
            query = select(IncomeTag).where(IncomeTag.user_id == user.id)
            income_tag: IncomeTag | None = session.exec(query).first()

            if not income_tag:
                income_tag = IncomeTag(
                    user_id=user.id,
                    income_id=get_or_create_income().id,
                    tag_id=get_or_create_tag().id,
                    tagged_at=utcnow()
                )
                session.add(income_tag)
                session.flush()
            return income_tag

        def get_or_create_transfer_tag() -> TransferTag:
            query = select(TransferTag).where(TransferTag.user_id == user.id)
            transfer_tag: TransferTag | None = session.exec(query).first()

            if not transfer_tag:
                transfer_tag = TransferTag(
                    user_id=user.id,
                    transfer_id=get_or_create_transfer().id,
                    tag_id=get_or_create_tag().id,
                    tagged_at=utcnow()
                )
                session.add(transfer_tag)
                session.flush()
            return transfer_tag

        def get_or_create_expense_tag() -> ExpenseTag:
            query = select(ExpenseTag).where(ExpenseTag.user_id == user.id)
            expense_tag: ExpenseTag | None = session.exec(query).first()

            if not expense_tag:
                expense_tag = ExpenseTag(
                    user_id=user.id,
                    expense_id=get_or_create_expense().id,
                    tag_id=get_or_create_tag().id,
                    tagged_at=utcnow()
                )
                session.add(expense_tag)
                session.flush()
            return expense_tag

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
        session.refresh(user)
        return user

    return create_user
