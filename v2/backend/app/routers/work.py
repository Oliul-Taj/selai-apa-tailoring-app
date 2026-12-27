"""Workshop app and operations console."""
from __future__ import annotations

from collections import Counter
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import audit
from app.core.accounts import User
from app.core.crypto import sign_token, verify_token
from app.core.database import get_db, utcnow
from app.core.files import save_image
from app.core.qr import qr_svg
from app.core.security import roles
from app.models import Ledger, Order, Review, Ticket, Workshop
from app.routers.common import advance, find_order, order_out, today
from app.services import capacity, money
from app.services.catalogue import FIT_WINDOW_HOURS, GARMENTS

router = APIRouter(tags=["Workshop and operations"])
TAILOR_STEPS = {"accepted", "received", "cutting", "stitching", "qc"}


def _shop(db: Session, user: User) -> Workshop:
    w = db.scalar(select(Workshop).where(Workshop.owner_id == user.id))
    if not w:
        raise HTTPException(404, "No workshop is linked to this account.")
    return w


def rating(db: Session, wid: str) -> dict:
    n, s = db.execute(select(func.count(), func.avg(Review.stitching)).where(Review.workshop_id == wid)).one()
    return {"reviews": n, "stitching": round(s, 1) if s else None}


@router.get("/workshop")
def my_workshop(user: User = Depends(roles("tailor")), db: Session = Depends(get_db)):
    w, wk = _shop(db, user), capacity.week_of(today())
    held = db.scalar(select(func.coalesce(func.sum(Order.wholesale), 0)).where(Order.workshop_id == w.id, Order.stage.in_(("ready", "delivered", "fit_issue"))))
    paid = db.scalars(select(Ledger).where(Ledger.account == f"workshop:{w.id}").order_by(Ledger.id.desc()).limit(30))
    return {"name": w.name, "weekly_cap": w.weekly_cap, "closed_dates": sorted(d for d in w.closed_dates if d >= today().isoformat()), "rating": rating(db, w.id),
            "weeks": [{"start": wk + timedelta(days=7 * i), "used": capacity.load(db, w, wk + timedelta(days=7 * i))} for i in range(4)],
            "balance": money.balance(db, f"workshop:{w.id}"), "held": held,
            "entries": [{"amount": e.amount, "at": e.at, "order": db.get(Order, e.order_id).code if e.order_id else None} for e in paid]}


class CapacityIn(BaseModel):
    weekly_cap: int = Field(ge=0, le=100)
    closed_dates: list[date] = Field([], max_length=60)


@router.put("/workshop/capacity")
def set_capacity(body: CapacityIn, user: User = Depends(roles("tailor")), db: Session = Depends(get_db)):
    w = _shop(db, user)
    w.weekly_cap, w.closed_dates = body.weekly_cap, sorted({d.isoformat() for d in body.closed_dates})
    db.commit()
    return my_workshop(user, db)


class StepIn(BaseModel):
    stage: str
    bag: str | None = Field(None, max_length=300)
    note: str = Field("", max_length=300)


@router.post("/orders/{code}/step")
def step(code: str, body: StepIn, user: User = Depends(roles("tailor", "ops")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if user.role == "tailor" and body.stage not in TAILOR_STEPS or user.role == "ops" and body.stage not in {"ready", "delivered", "stitching"}:
        raise HTTPException(403, "That step belongs to someone else.")
    if user.role == "ops" and body.stage == "stitching" and o.stage != "qc":
        raise HTTPException(409, "Use the fit ticket to send this back.")
    if body.stage == "received":  # wrong bag = wrong fabric; the scan makes that impossible to miss
        got = verify_token("BAG", body.bag or "")
        if not (got and got["c"] == o.code) and (body.bag or "").strip().upper() != o.code:
            raise HTTPException(409, "This bag belongs to another order. Check the tag.")
    if body.stage == "qc" and not o.qc_photo:
        raise HTTPException(409, "Take a photo of the finished garment first.")
    advance(db, o, body.stage, user, body.note)
    if body.stage == "delivered":
        o.delivered_at = utcnow()
        if o.pay_method == "cod" and not o.paid:
            money.collect(db, o)
        for t in db.scalars(select(Ticket).where(Ticket.order_id == o.id, Ticket.status == "altering")):
            t.status = "resolved"
    if body.stage == "stitching" and user.role == "ops":
        o.qc_photo = None
    db.commit()
    return order_out(db, o, user)


@router.post("/orders/{code}/decline")
def decline(code: str, user: User = Depends(roles("tailor")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if o.stage != "offered":
        raise HTTPException(409, "Only a new job can be declined.")
    others = capacity.available(db, o.zone, o.garment, o.due_on, skip=o.workshop_id)
    advance(db, o, "confirmed", user, "Declined by workshop")
    if others:
        o.workshop_id = others[0].id
    db.commit()
    return {"ok": True}


@router.post("/orders/{code}/qc-photo")
def qc_photo(code: str, photo: UploadFile = File(), user: User = Depends(roles("tailor")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if o.stage != "stitching":
        raise HTTPException(409, "Add the photo when stitching is finished.")
    o.qc_photo = save_image(photo)
    db.commit()
    return order_out(db, o, user)


# --- Operations ------------------------------------------------------------------------------
@router.get("/ops/board")
def board(user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    rows, now = db.scalars(select(Order)).all(), utcnow()
    done = [o for o in rows if o.stage in ("delivered", "completed", "fit_issue", "refunded")]
    late, stage = [o for o in rows if o.due_on < today() and o.stage in capacity.LIVE + ("ready",)], Counter(o.stage for o in rows)
    tickets = db.scalars(select(Ticket)).all()
    sold = [o for o in rows if o.stage == "completed"]
    on_time = [o for o in done if o.delivered_at and o.delivered_at.date() <= o.due_on]
    b = money.balances(db)
    return {"stages": stage, "late": [o.code for o in late], "gmv": sum(o.total for o in done), "orders_done": len(done),
            "margin_pct": round(100 * sum(o.total - o.wholesale for o in sold) / sum(o.total for o in sold), 1) if sold else None,
            "alteration_pct": round(100 * len({t.order_id for t in tickets}) / len(done), 1) if done else None,
            "on_time_pct": round(100 * len(on_time) / len(done), 1) if done else None,
            "escrow": b.get("escrow", 0), "payable": sum(v for k, v in b.items() if k.startswith("workshop:")), "ledger_ok": sum(b.values()) == 0,
            "due_release": sum(1 for o in rows if o.stage == "delivered" and now - o.delivered_at > timedelta(hours=FIT_WINDOW_HOURS))}


@router.get("/ops/workshops")
def workshops(user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    wk = capacity.week_of(today())
    return [{"id": w.id, "name": w.name, "zone": w.zone, "skills": w.skills, "weekly_cap": w.weekly_cap, "active": w.active, "rating": rating(db, w.id),
             "weeks": [capacity.load(db, w, wk + timedelta(days=7 * i)) for i in range(4)], "balance": money.balance(db, f"workshop:{w.id}")} for w in db.scalars(select(Workshop).order_by(Workshop.name))]


class WorkshopIn(BaseModel):
    skills: list[str]
    active: bool


@router.put("/ops/workshops/{workshop_id}")
def edit_workshop(workshop_id: str, body: WorkshopIn, user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    w = db.get(Workshop, workshop_id)
    if not w or any(s not in GARMENTS for s in body.skills):
        raise HTTPException(422, "Unknown workshop or garment.")
    w.skills, w.active = [g for g in GARMENTS if g in body.skills], body.active
    audit.record(db, user, "workshop.updated", "workshop", w.id, {"skills": w.skills, "active": w.active})
    db.commit()
    return {"ok": True}


class AssignIn(BaseModel):
    workshop_id: str


@router.post("/orders/{code}/assign")
def assign(code: str, body: AssignIn, user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    o, w = find_order(db, user, code), db.get(Workshop, body.workshop_id)
    if not w or not w.active or o.garment not in w.skills:
        raise HTTPException(422, "That workshop does not make this garment.")
    audit.lock(db)
    if w.id != o.workshop_id and not capacity.can_take(db, w, o.garment, o.due_on):
        raise HTTPException(409, "That workshop is full or closed for this date.")
    o.workshop_id = w.id
    advance(db, o, "offered", user, w.name)
    db.commit()
    db.refresh(o)
    return order_out(db, o, user)


@router.get("/orders/{code}/bag-tag")
def bag_tag(code: str, user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    return {"code": o.code, "garment": o.garment, "due_on": o.due_on, "sample": o.fit_method == "sample", "qr_svg": qr_svg(sign_token("BAG", {"c": o.code}))}


class ResolveIn(BaseModel):
    outcome: Literal["alter", "refund", "reject"]
    note: str = Field(min_length=3, max_length=300)


@router.post("/tickets/{ticket_id}/resolve")
def resolve(ticket_id: str, body: ResolveIn, user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    t = db.get(Ticket, ticket_id)
    if not t or t.status != "open":
        raise HTTPException(409, "This ticket is already handled.")
    o, t.outcome = t.order, body.outcome
    if body.outcome == "alter":
        t.status, o.qc_photo, o.due_on = "altering", None, today() + timedelta(days=3)
        advance(db, o, "stitching", user, f"Free alteration: {body.note}")
    elif body.outcome == "refund":
        t.status = "resolved"
        money.refund(db, o)
        advance(db, o, "refunded", user, body.note)
    else:
        t.status = "resolved"
        money.release(db, o)
        advance(db, o, "completed", user, body.note)
    db.commit()
    return order_out(db, o, user)


@router.post("/ops/release-due")
def release_due(user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    """Closes fit windows that passed quietly. Run it from cron every hour in production."""
    n = 0
    for o in db.scalars(select(Order).where(Order.stage == "delivered", Order.delivered_at < utcnow() - timedelta(hours=FIT_WINDOW_HOURS))).all():
        money.release(db, o)
        advance(db, o, "completed", None, "Fit window closed")
        n += 1
    db.commit()
    return {"released": n}


class PayoutIn(BaseModel):
    amount: int = Field(gt=0)
    reference: str = Field(min_length=3, max_length=40)


@router.post("/ops/workshops/{workshop_id}/payout")
def payout(workshop_id: str, body: PayoutIn, user: User = Depends(roles("ops")), db: Session = Depends(get_db)):
    """Records a bank or bKash transfer already made outside the system. It moves no money."""
    if not db.get(Workshop, workshop_id):
        raise HTTPException(404, "Workshop not found.")
    audit.record(db, user, "payout.recorded", "workshop", workshop_id, body.model_dump())  # also takes the write lock
    if money.balance(db, f"workshop:{workshop_id}") < body.amount:
        raise HTTPException(409, "That is more than the workshop has earned.")
    if not money.post(db, f"payout:{body.reference}", None, (f"workshop:{workshop_id}", -body.amount), ("out:payouts", body.amount)):
        raise HTTPException(409, "This transfer reference was already recorded.")
    db.commit()
    return {"balance": money.balance(db, f"workshop:{workshop_id}")}
