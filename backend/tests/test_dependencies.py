from backend.app.dependencies import get_current_user_id
from backend.app.models import User


def test_get_current_user_id():
    user = User(id=1, login="testuser", password_hash="hash")
    assert get_current_user_id(current_user=user) == 1
