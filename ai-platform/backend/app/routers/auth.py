from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import User, audit, get_db
from ..security import COOKIE, current_user, hash_password, login_limiter, make_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: str = Field(max_length=255)
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=10, max_length=200)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if "@" not in v or "." not in v.split("@")[-1] or " " in v:
            raise ValueError("Enter a valid email address")
        return v


class LoginIn(BaseModel):
    email: str
    password: str


def user_out(u: User) -> dict:
    return {"id": u.id, "email": u.email, "name": u.name, "role": u.role}


def _set_cookie(resp: Response, user: User) -> None:
    s = get_settings()
    resp.set_cookie(COOKIE, make_token(user), httponly=True, samesite="lax", secure=s.cookie_secure,
                    max_age=s.session_hours * 3600, path="/")


@router.get("/status")
def status(db: Session = Depends(get_db)):
    n = db.scalar(select(func.count()).select_from(User)) or 0
    return {"has_users": n > 0, "registration_open": n == 0 or get_settings().registration == "open"}


@router.post("/register")
def register(body: RegisterIn, resp: Response, request: Request, db: Session = Depends(get_db)):
    login_limiter.check("reg:" + (request.client.host if request.client else "?"))
    n = db.scalar(select(func.count()).select_from(User)) or 0
    if n > 0 and get_settings().registration != "open":
        raise HTTPException(403, "Sign-up is closed. Ask an administrator to add you.")
    if db.scalar(select(User).where(User.email == body.email)):
        raise HTTPException(409, "That email is already registered")
    user = User(email=body.email, name=body.name.strip(), password_hash=hash_password(body.password),
                role="owner" if n == 0 else "member")
    db.add(user)
    db.commit()
    audit(db, user.id, "register", user.role)
    _set_cookie(resp, user)
    return user_out(user)


@router.post("/login")
def login(body: LoginIn, resp: Response, request: Request, db: Session = Depends(get_db)):
    login_limiter.check("login:" + (request.client.host if request.client else "?"))
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if not user or not verify_password(body.password, user.password_hash) or not user.is_active:
        raise HTTPException(401, "Wrong email or password")
    audit(db, user.id, "login")
    _set_cookie(resp, user)
    return user_out(user)


@router.post("/logout")
def logout(resp: Response):
    resp.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(current_user)):
    return user_out(user)
