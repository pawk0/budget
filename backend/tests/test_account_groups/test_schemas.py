import pytest
from pydantic import ValidationError
from backend.app.schemas import (
    AccountGroupCreate,
    AccountGroupResponse,
    AccountGroupUpdate
)


# AccountGroupCreate Schema Tests
@pytest.mark.parametrize("test_data, expected", [
    # Valid cases
    ({"name": "Personal", "note": "Test note"}, True),
    ({"name": "A" * 30}, True),  # Max length
    ({"name": "Biz", "note": "A" * 1000}, True),  # Long note

    # Invalid cases
    ({"name": "A"}, False),  # Name too short
    ({"name": "A" * 31}, False),  # Name too long
    ({}, False),  # Missing required
    ({"name": "Valid", "note": 123}, False),  # Invalid note type
])
def test_account_group_create_schema(test_data, expected):
    try:
        AccountGroupCreate(**test_data)
        assert expected
    except ValidationError:
        assert not expected


# AccountGroupUpdate Schema Tests
@pytest.mark.parametrize("test_data, expected", [
    # Valid cases
    ({"name": "Updated"}, True),
    ({"name": "Updated", "note": "New note"}, True),
    ({"note": "New note"}, True),

    # Invalid cases
    ({"name": "A" * 30, "note": None}, False),
    ({"name": "A"}, False),
    ({"name": "A" * 31}, False),
    ({"note": 123}, False),
])
def test_account_group_update_schema(test_data, expected):
    try:
        AccountGroupUpdate(**test_data)
        assert expected
    except ValidationError:
        assert not expected


# AccountGroupResponse Schema Test
def test_account_group_response_schema():
    test_data = {
        "id": 1,
        "user_id": 1,
        "name": "Test Group",
        "note": "Test Note"
    }

    response = AccountGroupResponse(**test_data)
    assert response.model_dump() == test_data
