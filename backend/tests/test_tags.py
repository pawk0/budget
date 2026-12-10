"""Tagging incomes, expenses and transfers via `/api/<parents>/{id}/tags/{tag_id}`.

The tags themselves are covered by test_resources.py. The three kinds of parent share one implementation, so each test
runs for each of them.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from backend.app.models.expense import Expense
from backend.app.models.income import Income
from backend.app.models.tag import ExpenseTag, IncomeTag, Tag, TransferTag
from backend.app.models.transfer import Transfer
from backend.app.models.user import User
from backend.tests.conftest import Factory

PARENTS = ["income", "expense", "transfer"]

pytestmark = pytest.mark.parametrize("kind", PARENTS)


def make_parent(make: Factory, kind: str) -> int:
    return getattr(make, kind)().id


def tags_url(kind: str, parent_id: int) -> str:
    return f"/api/{kind}s/{parent_id}/tags"


def test_tag_and_untag(client: TestClient, make: Factory, kind: str):
    parent_id, tag = make_parent(make, kind), make.tag()
    url = f"{tags_url(kind, parent_id)}/{tag.id}"
    link = {f"{kind}_id": parent_id, "tag_id": tag.id}

    response = client.post(url)
    assert response.status_code == 201
    assert response.json() == link
    assert client.get(url).json() == link
    assert client.get(tags_url(kind, parent_id)).json() == [link]
    assert client.get(f"/api/{kind}s/{parent_id}").json()["tag_ids"] == [tag.id]
    assert client.get(f"/api/tags/{tag.id}").json()[f"{kind}_ids"] == [parent_id]

    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert client.get(tags_url(kind, parent_id)).json() == []


def test_tag_twice_is_refused(client: TestClient, make: Factory, kind: str):
    url = f"{tags_url(kind, make_parent(make, kind))}/{make.tag().id}"
    assert client.post(url).status_code == 201

    response = client.post(url)
    assert response.status_code == 400
    assert "already associated" in response.json()["detail"]


def test_untag_when_not_tagged(client: TestClient, make: Factory, kind: str):
    response = client.delete(f"{tags_url(kind, make_parent(make, kind))}/{make.tag().id}")
    assert response.status_code == 404
    assert f"not associated with this {kind}" in response.json()["detail"]


def test_parent_and_tag_must_be_own_existing_rows(client: TestClient, make: Factory, make_other: Factory, kind: str):
    parent_id, tag_id = make_parent(make, kind), make.tag().id

    for bad_parent in (make_parent(make_other, kind), 9999):
        response = client.post(f"{tags_url(kind, bad_parent)}/{tag_id}")
        assert response.status_code == 400
        assert f"Invalid {kind}" in response.json()["detail"]

    for bad_tag in (make_other.tag().id, 9999):
        response = client.post(f"{tags_url(kind, parent_id)}/{bad_tag}")
        assert response.status_code == 400
        assert "Invalid tag" in response.json()["detail"]


def test_other_users_links_are_invisible(client: TestClient, other_client: TestClient, make_other: Factory, kind: str):
    parent_id, tag_id = make_parent(make_other, kind), make_other.tag().id
    url = f"{tags_url(kind, parent_id)}/{tag_id}"
    assert other_client.post(url).status_code == 201

    assert client.get(url).status_code == 404
    assert client.get(tags_url(kind, parent_id)).json() == []
    assert client.delete(url).status_code == 404
    assert other_client.get(url).status_code == 200


def test_deleting_parent_removes_its_links(client: TestClient, make: Factory, kind: str):
    parent_id, tag = make_parent(make, kind), make.tag()
    assert client.post(f"{tags_url(kind, parent_id)}/{tag.id}").status_code == 201

    assert client.delete(f"/api/{kind}s/{parent_id}").status_code == 204
    assert client.get(f"/api/tags/{tag.id}").json()[f"{kind}_ids"] == []


def test_deleting_tag_removes_its_links(client: TestClient, make: Factory, kind: str):
    parent_id, tag = make_parent(make, kind), make.tag()
    assert client.post(f"{tags_url(kind, parent_id)}/{tag.id}").status_code == 201

    assert client.delete(f"/api/tags/{tag.id}").status_code == 204
    assert client.get(f"/api/{kind}s/{parent_id}").json()["tag_ids"] == []


@pytest.mark.parametrize(("method", "suffix"), [("GET", ""), ("GET", "/1"), ("POST", "/1"), ("DELETE", "/1")])
def test_requires_authentication(client: TestClient, kind: str, method: str, suffix: str):
    client.headers.pop("Authorization")
    assert client.request(method, tags_url(kind, 1) + suffix).status_code == 401


PARENT_MODELS = {"income": (Income, IncomeTag), "expense": (Expense, ExpenseTag), "transfer": (Transfer, TransferTag)}


@pytest.mark.parametrize("deleted", ["parent", "tag", "user"])
def test_links_go_when_the_database_deletes_a_side(
    session: Session, test_user: User, make: Factory, kind: str, deleted: str
):
    """Deleting in SQL, not through the ORM (e.g. the cascade from users), also removes the tag links."""
    model, link_model = PARENT_MODELS[kind]
    parent, tag = getattr(make, kind)(), make.tag()
    parent.tags.append(tag)
    session.commit()

    statement = {
        "parent": delete(model).where(model.id == parent.id),
        "tag": delete(Tag).where(Tag.id == tag.id),
        "user": delete(User).where(User.id == test_user.id),
    }[deleted]
    session.execute(statement)
    session.commit()

    assert session.scalar(select(func.count()).select_from(link_model)) == 0
