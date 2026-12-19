"""The OpenAPI schema a frontend client is generated from: operation ids and the error responses declared."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app

type Operations = dict[str, dict[str, Any]]


@pytest.fixture
def operations(client: TestClient) -> Operations:
    """Each operation of the schema, by its operation id."""
    schema = client.get("/openapi.json").json()
    found = [operation for path in schema["paths"].values() for operation in path.values()]
    by_id = {operation["operationId"]: operation for operation in found}
    assert len(by_id) == len(found), "operation ids must be unique"
    return by_id


def error_codes(operation: dict[str, Any]) -> set[str]:
    return {code for code in operation["responses"] if code.startswith("4") and code != "422"}


def test_operation_ids_are_the_endpoint_names(operations: Operations) -> None:
    assert {"login", "get_me", "update_me", "get_expenses", "create_expense_payment_split"} <= operations.keys()
    assert all(operation_id.isidentifier() for operation_id in operations)


def test_public_operations_declare_their_own_errors(operations: Operations) -> None:
    assert error_codes(operations["health_check"]) == set()
    assert error_codes(operations["login"]) == {"401"}
    assert error_codes(operations["refresh"]) == {"401"}
    assert error_codes(operations["logout"]) == set()
    assert error_codes(operations["create_user"]) == {"400"}


@pytest.mark.parametrize(
    ("operation_id", "codes"),
    [
        ("get_expenses", {"401"}),
        ("get_me", {"401"}),
        ("update_me", {"400", "401"}),
        ("change_password", {"400", "401"}),
        ("create_expense", {"400", "401"}),
        ("get_expense", {"401", "404"}),
        ("update_expense", {"400", "401", "404"}),
        ("delete_expense", {"401", "404"}),
        ("create_expense_item", {"400", "401", "404"}),
        ("remove_expense_tag", {"401", "404"}),
    ],
)
def test_authenticated_operations_get_errors_by_rule(
    operations: Operations, operation_id: str, codes: set[str]
) -> None:
    assert error_codes(operations[operation_id]) == codes


def test_deletes_refused_while_in_use_declare_400(operations: Operations) -> None:
    refusable = {
        operation_id
        for operation_id, operation in operations.items()
        if operation_id.startswith("delete_") and "400" in operation["responses"]
    }
    assert refusable == {
        "delete_account_group",
        "delete_bank_account",
        "delete_currency",
        "delete_income_category",
        "delete_liability_category",
        "delete_product_category",
        "delete_product",
        "delete_shop",
    }
    assert "still in use" in operations["delete_shop"]["responses"]["400"]["description"].lower()


def test_error_responses_refer_to_error_response(client: TestClient, operations: Operations) -> None:
    schema = client.get("/openapi.json").json()
    assert schema["components"]["schemas"]["ErrorResponse"]["required"] == ["detail"]
    for operation in operations.values():
        for code in error_codes(operation):
            content = operation["responses"][code]["content"]["application/json"]
            assert content["schema"] == {"$ref": "#/components/schemas/ErrorResponse"}


def test_responses_require_fields_that_have_defaults(client: TestClient) -> None:
    """A response always carries every field, so a client need not treat one with a default as missing."""
    schemas = client.get("/openapi.json").json()["components"]["schemas"]
    assert {"kind", "note", "is_visible", "is_included_in_total"} <= set(schemas["BankAccountResponse"]["required"])
    # Required but nullable: sent as null.
    assert "parent_id" in schemas["IncomeCategoryResponse"]["required"]
    # A request may still leave them out.
    assert schemas["BankAccountCreate"]["required"] == ["bank_account_group_id", "currency_id", "name"]


def test_schema_is_built_once() -> None:
    assert app.openapi() is app.openapi()


@pytest.mark.parametrize(
    ("method", "path", "status"),
    [
        ("get", "/api/expenses/999999", 404),
        ("post", "/api/expenses", 400),
    ],
)
def test_errors_have_the_declared_body(client: TestClient, method: str, path: str, status: int) -> None:
    body = {"shop_id": 999999, "transaction_currency_id": 999999, "expense_date": "2026-01-01T00:00:00Z"}
    response = client.request(method, path, json=body if method == "post" else None)
    assert response.status_code == status
    assert set(response.json()) == {"detail"}
    assert isinstance(response.json()["detail"], str)


def test_unauthenticated_error_has_the_declared_body(client: TestClient) -> None:
    client.headers.pop("Authorization")
    response = client.get("/api/expenses")
    assert response.status_code == 401
    assert set(response.json()) == {"detail"}
