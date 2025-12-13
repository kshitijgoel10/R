from __future__ import annotations

from dataclasses import dataclass

from fastapi import Depends, HTTPException, Request
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.orm import Session

from coworking_app.db import SessionLocal
from coworking_app.models import Role, User


# Use PBKDF2 to avoid bcrypt runtime issues across environments.
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return pwd_context.verify(password, password_hash)


def get_db() -> Session:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@dataclass(frozen=True)
class CurrentUser:
    id: int
    email: str
    role: Role
    company_id: int | None


def get_current_user(request: Request, db: Session = Depends(get_db)) -> CurrentUser:
    user_id = request.session.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Not authenticated")

    user = db.scalar(select(User).where(User.id == int(user_id)))
    if not user:
        request.session.clear()
        raise HTTPException(status_code=401, detail="Not authenticated")

    return CurrentUser(id=user.id, email=user.email, role=user.role, company_id=user.company_id)


def require_role(*roles: Role):
    def _dep(u: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if u.role not in roles:
            raise HTTPException(status_code=403, detail="Forbidden")
        return u

    return _dep
