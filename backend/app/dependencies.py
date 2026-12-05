from fastapi import Depends, HTTPException

from .models import User
from .security import get_current_user


def get_valid_user_id(current_user: User = Depends(get_current_user)) -> int:
    if current_user.id is None:
        raise HTTPException(status_code=400, detail="User id must be set.")
    return current_user.id
