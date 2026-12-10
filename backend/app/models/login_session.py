from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..utils import utcnow
from .base import Base, IntPK, UserFK

if TYPE_CHECKING:
    from .user import User


class LoginSession(Base):
    """One sign-in of a user: it lasts until logout, a password change or `expires_at`.

    The refresh token that renews it is stored only as a hash, and every access token names its session, so deleting
    the row signs that client out at once.
    """

    __tablename__ = "login_sessions"
    id: Mapped[IntPK]
    user_id: Mapped[UserFK] = mapped_column(index=True)
    refresh_token_hash: Mapped[str] = mapped_column(String(64), unique=True, doc="SHA-256 of the refresh token")
    created_at: Mapped[datetime] = mapped_column(default=utcnow, doc="Signed in at")
    expires_at: Mapped[datetime] = mapped_column(doc="The refresh token's expiry, moved forward on each refresh")

    # Relationships:
    user: Mapped[User] = relationship(back_populates="login_sessions")
