"""Conversations are private: every query is filtered by the signed-in user's id."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..db import Conversation, Message, User, audit, get_db, utcnow
from ..security import current_user

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def conv_out(c: Conversation) -> dict:
    return {"id": c.id, "title": c.title, "archived": c.archived,
            "created_at": c.created_at.isoformat(), "updated_at": c.updated_at.isoformat()}


def msg_out(m: Message) -> dict:
    return {"id": m.id, "role": m.role, "content": m.content, "provider": m.provider, "model": m.model,
            "status": m.status, "created_at": m.created_at.isoformat()}


def own_conversation(db: Session, user: User, cid: int) -> Conversation:
    c = db.get(Conversation, cid)
    if not c or c.user_id != user.id:
        raise HTTPException(404, "Conversation not found")
    return c


@router.get("")
def list_conversations(archived: bool = False, q: str | None = Query(None, max_length=200),
                       user: User = Depends(current_user), db: Session = Depends(get_db)):
    stmt = select(Conversation).where(Conversation.user_id == user.id, Conversation.archived == archived)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(
            Conversation.title.ilike(like),
            Conversation.id.in_(select(Message.conversation_id).where(Message.content.ilike(like))),
        ))
    rows = db.scalars(stmt.order_by(Conversation.updated_at.desc()).limit(500)).all()
    return [conv_out(c) for c in rows]


@router.post("")
def create_conversation(user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = Conversation(user_id=user.id)
    db.add(c)
    db.commit()
    return conv_out(c)


@router.get("/{cid}")
def get_conversation(cid: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = own_conversation(db, user, cid)
    return {**conv_out(c), "messages": [msg_out(m) for m in c.messages]}


class PatchIn(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    archived: bool | None = None


@router.patch("/{cid}")
def patch_conversation(cid: int, body: PatchIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = own_conversation(db, user, cid)
    if body.title is not None:
        c.title = body.title.strip()
    if body.archived is not None:
        c.archived = body.archived
    c.updated_at = utcnow()
    db.commit()
    return conv_out(c)


@router.delete("/{cid}")
def delete_conversation(cid: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = own_conversation(db, user, cid)
    db.delete(c)
    db.commit()
    audit(db, user.id, "delete_conversation", str(cid))
    return {"ok": True}
