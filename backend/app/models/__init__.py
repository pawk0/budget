"""Loads every model module, so that SQLAlchemy knows all tables and mapped classes.

Relationships name their target class as a string, which SQLAlchemy resolves only once that class is
loaded, and `Base.metadata.create_all` creates only the tables it has seen. Importing anything from
this package runs this file first, so a module that uses one model gets all of them. Import a model
from the module that defines it, e.g. `from ..models.expense import Expense`.
"""

from . import (
    bank_account,
    currency,
    exchange_rate,
    expense,
    income,
    liability,
    login_session,
    product,
    shop,
    tag,
    transfer,
    user,
)
