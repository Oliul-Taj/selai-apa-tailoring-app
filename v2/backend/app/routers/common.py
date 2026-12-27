"""Order state machine and shared views."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import audit
from app.core.accounts import User
from app.core.database import get_db, utcnow
from app.core.files import path_of
from app.core.security import roles
from app.models import Order, OrderEvent, Review, Ticket, Workshop
from app.services.catalogue import FIT_WINDOW_HOURS, GARMENTS

router = APIRouter(tags=["Orders"])
FLOW: dict[str, tuple[str, ...]] = {
    "placed": ("awaiting_payment", "confirmed"), "awaiting_payment": ("confirmed", "cancelled"), "confirmed": ("offered", "cancelled"),
    "offered": ("accepted", "confirmed", "cancelled"), "accepted": ("received", "cancelled"), "received": ("cutting",), "cutting": ("stitching",),
    "stitching": ("qc",), "qc": ("ready", "stitching"), "ready": ("delivered",), "delivered": ("completed", "fit_issue"),
    "fit_issue": ("stitching", "refunded", "completed"),
}


def today() -> date:
    return datetime.now(ZoneInfo("Asia/Dhaka")).date()


def advance(db: Session, o: Order, stage: str, user: User | None, note: str = "") -> None:
    """Only listed moves are possible, and two people pressing at once cannot both win."""
    if stage not in FLOW.get(o.stage, ()):
        raise HTTPException(409, f"An order that is {o.stage.replace('_', ' ')} cannot become {stage.replace('_', ' ')}.")
    if not db.execute(update(Order).where(Order.id == o.id, Order.stage == o.stage).values(stage=stage).execution_options(synchronize_session=False)).rowcount:
        raise HTTPException(409, "Someone just updated this order. Reload to see it.")
    db.refresh(o, ["stage"])
    db.add(OrderEvent(order_id=o.id, stage=stage, note=note, by=user.full_name if user else "Selai Apa"))
    audit.record(db, user, f"order.{stage}", "order", o.code, {"note": note} if note else {})


def find_order(db: Session, user: User, code: str) -> Order:
    o = db.scalar(select(Order).where(Order.code == code.upper()))
    ok = o and (user.role == "ops" or (user.role == "customer" and o.customer_id == user.id)
                or (user.role == "tailor" and o.workshop and o.workshop.owner_id == user.id and o.stage not in ("placed", "awaiting_payment", "confirmed", "cancelled")))
    if not ok:
        raise HTTPException(404, "Order not found.")
    return o


def order_out(db: Session, o: Order, user: User) -> dict:
    ticket = db.scalar(select(Ticket).where(Ticket.order_id == o.id).order_by(Ticket.created_at.desc()))
    out = {"code": o.code, "garment": o.garment, "options": o.options, "express": o.express, "fit_method": o.fit_method, "stage": o.stage,
           "instructions": o.instructions, "fabric_note": o.fabric_note, "zone": o.zone, "pickup_on": o.pickup_on, "pickup_slot": o.pickup_slot, "due_on": o.due_on,
           "has_design": bool(o.design_photo), "has_qc": bool(o.qc_photo), "created_at": o.created_at, "delivered_at": o.delivered_at,
           "fields": GARMENTS[o.garment].fields, "measurements": o.measurements, "workshop": o.workshop.name if o.workshop else None,
           "late": o.due_on < today() and o.stage in ("offered", "accepted", "received", "cutting", "stitching", "qc"),
           "events": [{"stage": e.stage, "at": e.at, "note": e.note} for e in db.scalars(select(OrderEvent).where(OrderEvent.order_id == o.id).order_by(OrderEvent.id))],
           "ticket": {"id": ticket.id, "areas": ticket.areas, "note": ticket.note, "status": ticket.status, "outcome": ticket.outcome} if ticket else None}
    if user.role == "tailor":  # a job card: no customer name, phone, address or retail price
        return {**out, "earning": o.wholesale}
    r = db.get(Review, o.id)
    out |= {"lines": o.lines, "total": o.total, "paid": o.paid, "pay_method": o.pay_method, "address": o.address, "phone": o.phone, "fabric_value": o.fabric_value,
            "fit_until": o.delivered_at + timedelta(hours=FIT_WINDOW_HOURS) if o.delivered_at else None,
            "review": {"stitching": r.stitching, "delivery": r.delivery, "comment": r.comment} if r else None}
    if user.role == "ops":
        from app.services.notify import whatsapp_link
        out |= {"customer": db.get(User, o.customer_id).full_name, "wholesale": o.wholesale, "margin": o.total - o.wholesale, "whatsapp": whatsapp_link(o), "workshop_id": o.workshop_id}
    return out


@router.get("/orders")
def orders(stage: str = "", user: User = Depends(roles("customer", "tailor", "ops")), db: Session = Depends(get_db)):
    q = select(Order).order_by(Order.due_on if user.role == "tailor" else Order.created_at.desc()).limit(200)
    if user.role == "customer":
        q = q.where(Order.customer_id == user.id)
    elif user.role == "tailor":
        q = q.join(Workshop).where(Workshop.owner_id == user.id, Order.stage.not_in(("placed", "awaiting_payment", "confirmed", "cancelled")))
    if stage:
        q = q.where(Order.stage.in_(stage.split(",")))
    return [order_out(db, o, user) for o in db.scalars(q)]


@router.get("/orders/{code}")
def order(code: str, user: User = Depends(roles("customer", "tailor", "ops")), db: Session = Depends(get_db)):
    return order_out(db, find_order(db, user, code), user)


@router.get("/orders/{code}/photo/{kind}")
def photo(code: str, kind: str, user: User = Depends(roles("customer", "tailor", "ops")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    return FileResponse(path_of({"design": o.design_photo, "qc": o.qc_photo}.get(kind) or ""), media_type="image/jpeg")
