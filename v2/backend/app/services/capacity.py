"""Weekly slot throttle: the guard against Eid overbooking."""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models import Order, Workshop
from app.services.catalogue import EXPRESS_DAYS, GARMENTS

HOLD_MINUTES = 30  # an unpaid online order keeps its place this long
LIVE = ("confirmed", "offered", "accepted", "received", "cutting", "stitching", "qc")


def week_of(d: date) -> date:
    return d - timedelta(days=(d.weekday() - 5) % 7)  # weeks start on Saturday in Bangladesh


def load(db: Session, w: Workshop, week: date) -> int:
    holding = and_(Order.stage == "awaiting_payment", Order.created_at > utcnow() - timedelta(minutes=HOLD_MINUTES))
    rows = db.execute(select(Order.garment).where(Order.workshop_id == w.id, or_(Order.stage.in_(LIVE), holding), Order.due_on >= week, Order.due_on < week + timedelta(days=7)))
    return sum(GARMENTS[g].slots for (g,) in rows)


def can_take(db: Session, w: Workshop, garment: str, due: date) -> bool:
    return w.active and garment in w.skills and due.isoformat() not in w.closed_dates and load(db, w, week_of(due)) + GARMENTS[garment].slots <= w.weekly_cap


def due_date(garment: str, pickup: date, express: bool) -> date:
    return pickup + timedelta(days=EXPRESS_DAYS if express else GARMENTS[garment].days)


def available(db: Session, zone: str, garment: str, due: date, skip: str | None = None) -> list[Workshop]:
    """Same-zone workshops first, then the least loaded."""
    rows = [w for w in db.scalars(select(Workshop)) if w.id != skip and can_take(db, w, garment, due)]
    return sorted(rows, key=lambda w: (w.zone != zone, load(db, w, week_of(due)) / w.weekly_cap, w.name))


def first_open_day(db: Session, zone: str, garment: str, start: date, express: bool) -> date | None:
    return next((d for d in (start + timedelta(days=i) for i in range(45)) if available(db, zone, garment, due_date(garment, d, express))), None)
