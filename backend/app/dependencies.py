from fastapi import Depends

from .models import User
from .security import get_current_user


def get_current_user_id(current_user: User = Depends(get_current_user)) -> int:
    return current_user.id
