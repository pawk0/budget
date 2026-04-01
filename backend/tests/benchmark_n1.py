import time
import statistics
from decimal import Decimal
from sqlalchemy import event, update
from sqlmodel import Session, create_engine, SQLModel, select
from backend.app.models import User, Currency
from backend.app.schemas.user import UserUpdate, UserCreate
from backend.app.crud.users import create_user, update_user

# Setup in-memory SQLite for benchmarking
engine = create_engine("sqlite:///:memory:")
SQLModel.metadata.create_all(engine)

def benchmark_update_user_base_currency():
    with Session(engine) as session:
        # 1. Setup: Create a user and 100 currencies
        user_in = UserCreate(login="bench_user", password="password123")
        user = create_user(session, user_in)
        session.commit()
        session.refresh(user)

        # The user already has 1 currency (PLN) from create_user
        # Let's add 99 more to reach 100
        for i in range(99):
            cur = Currency(
                name=f"Currency {i}",
                iso_code=f"C{i:02}",
                exchange_rate=Decimal("2.0"),
                user_id=user.id,
                is_custom=False
            )
            session.add(cur)
        session.commit()

        # CLEAR SESSION to ensure we are not starting with loaded objects
        session.expunge_all()
        user = session.exec(select(User).where(User.login == "bench_user")).one()

        # Get one of the currencies to set as new base
        new_base = session.exec(select(Currency).where(Currency.iso_code == "C00")).one()

        # 2. Measurement setup
        queries = []
        @event.listens_for(engine, "before_cursor_execute")
        def count_queries(conn, cursor, statement, parameters, context, executemany):
            nonlocal queries
            # For executemany (like bulk_update_mappings)
            if executemany:
                queries.append((statement, len(parameters)))
            else:
                queries.append((statement, 1))

        # 3. Execution
        print("Starting update_user...")
        start_time = time.perf_counter()

        update_data = UserUpdate(base_currency_id=new_base.id)
        update_user(session, update_data, user)
        session.commit()

        end_time = time.perf_counter()

        # 4. Results
        duration = end_time - start_time
        print(f"Update User Base Currency (100 currencies):")
        print(f"  Duration: {duration:.4f} seconds")
        print(f"  Queries recorded:  {len(queries)}")
        total_stmts = 0
        for i, (q, count) in enumerate(queries):
            print(f"  Query {i+1}: {q[:100]}... (count: {count})")
            total_stmts += count
        print(f"  Total SQL statements: {total_stmts}")

if __name__ == "__main__":
    benchmark_update_user_base_currency()
