"""Customer side: sign-up, price quote, measurement vault, checkout, tracking, fit tickets, reviews."""
from __future__ import annotations

import re
import secrets
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import audit, security
from app.core.accounts import Tenant, User
from app.core.config import get_settings
from app.core.database import get_db, utcnow
from app.core.files import save_image
from app.core.security import roles
from app.models import Order, Profile, Review, Ticket
from app.routers.common import advance, find_order, order_out, today
from app.services import capacity, money
from app.services.catalogue import (DELIVERY_FEE, EXPRESS_FEE, FABRIC_COVER_CAP, FIT_WINDOW_HOURS, FREE_DELIVERY_OVER, GARMENTS, MEASURES,
                                    OPTIONS, SLOTS, VISIT_FEE, ZONES, check_measurements, quote)

router = APIRouter(tags=["Customer"])
_BN = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


class SignupIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=200)
    password: str = Field(min_length=8, max_length=200)


@router.post("/signup", status_code=201)
def signup(body: SignupIn, db: Session = Depends(get_db)):
    tenant = db.scalar(select(Tenant)) or Tenant(name="Selai Apa")
    db.add(tenant)
    db.flush()
    u = User(tenant_id=tenant.id, email=body.email.lower(), password_hash=security.hash_password(body.password), full_name=body.full_name, role="customer")
    db.add(u)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "An account with this email exists. Sign in instead.")
    audit.record(db, u, "customer.joined", "user", u.id)
    out = security.issue_tokens(db, u)
    db.commit()
    return out


@router.get("/catalogue")
def catalogue(db: Session = Depends(get_db)):
    """Public: shoppers from an ad see prices before making an account."""
    return {"garments": [{"id": k, "en": g.en, "bn": g.bn, "price": g.price, "days": g.days, "options": g.options, "fields": g.fields} for k, g in GARMENTS.items()],
            "options": {k: {"en": o[0], "bn": o[1], "price": o[2]} for k, o in OPTIONS.items()},
            "measures": {k: {"en": m[0], "bn": m[1], "min": m[2], "max": m[3], "how_en": m[4], "how_bn": m[5]} for k, m in MEASURES.items()},
            "zones": {k: {"en": z[0], "bn": z[1]} for k, z in ZONES.items()}, "slots": {k: {"en": s[0], "bn": s[1]} for k, s in SLOTS.items()},
            "fees": {"delivery": DELIVERY_FEE, "free_over": FREE_DELIVERY_OVER, "visit": VISIT_FEE, "express": EXPRESS_FEE, "fit_hours": FIT_WINDOW_HOURS, "fabric_cap": FABRIC_COVER_CAP},
            "sandbox": get_settings().SANDBOX}


class QuoteIn(BaseModel):
    garment: str
    options: list[str] = []
    express: bool = False
    fit_method: Literal["sample", "profile", "visit"] = "sample"
    zone: str = "uttara"

    @field_validator("garment")
    @classmethod
    def _g(cls, v):
        if v not in GARMENTS:
            raise ValueError("choose a garment from the list")
        return v

    @field_validator("zone")
    @classmethod
    def _z(cls, v):
        if v not in ZONES:
            raise ValueError("we do not serve this area yet")
        return v


def _options(body: QuoteIn) -> list[str]:
    allowed = GARMENTS[body.garment].options
    if any(o not in allowed for o in body.options):
        raise HTTPException(422, "One of the extras is not offered for this garment.")
    if body.express and GARMENTS[body.garment].slots > 1:
        raise HTTPException(422, "Express is only for kameez, blouse and alterations.")
    return sorted(set(body.options), key=allowed.index)


@router.post("/quote")
def get_quote(body: QuoteIn, db: Session = Depends(get_db)):
    opts, start = _options(body), today() + timedelta(days=1)
    q, day = quote(body.garment, opts, body.express, body.fit_method), capacity.first_open_day(db, body.zone, body.garment, start, body.express)
    q.pop("wholesale")
    return {**q, "first_pickup": day, "ready_by": capacity.due_date(body.garment, day, body.express) if day else None}


# --- Measurement vault -----------------------------------------------------------------------
class ProfileIn(BaseModel):
    label: str = Field(min_length=1, max_length=60)
    values: dict[str, float]

    @field_validator("values")
    @classmethod
    def _v(cls, v):
        for k, x in v.items():
            if k not in MEASURES:
                raise ValueError(f"unknown measurement {k}")
            if not MEASURES[k][2] <= x <= MEASURES[k][3]:
                raise ValueError(f"{MEASURES[k][0]} should be {MEASURES[k][2]:g} to {MEASURES[k][3]:g} inches")
        return v


def _profile(p: Profile) -> dict:
    return {"id": p.id, "label": p.label, "values": p.values, "updated_at": p.updated_at}


@router.get("/profiles")
def profiles(user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    return [_profile(p) for p in db.scalars(select(Profile).where(Profile.user_id == user.id).order_by(Profile.updated_at.desc()))]


@router.post("/profiles", status_code=201)
def add_profile(body: ProfileIn, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    if db.scalar(select(func.count()).select_from(Profile).where(Profile.user_id == user.id)) >= 12:
        raise HTTPException(409, "You can keep up to 12 measurement sets.")
    p = Profile(user_id=user.id, **body.model_dump())
    db.add(p)
    db.commit()
    return _profile(p)


def _own_profile(db: Session, user: User, pid: str) -> Profile:
    p = db.get(Profile, pid)
    if not p or p.user_id != user.id:
        raise HTTPException(404, "Measurement set not found.")
    return p


@router.put("/profiles/{profile_id}")
def edit_profile(profile_id: str, body: ProfileIn, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    p = _own_profile(db, user, profile_id)
    p.label, p.values = body.label, body.values
    db.commit()
    return _profile(p)


@router.delete("/profiles/{profile_id}", status_code=204)
def delete_profile(profile_id: str, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    db.delete(_own_profile(db, user, profile_id))
    db.commit()


# --- Checkout --------------------------------------------------------------------------------
class OrderIn(QuoteIn):
    request_id: str = Field(min_length=8, max_length=40)
    profile_id: str | None = None
    instructions: str = Field("", max_length=1000)
    fabric_note: str = Field("", max_length=300)
    fabric_value: int = Field(0, ge=0, le=1_000_000)
    address: str = Field(min_length=8, max_length=300)
    phone: str
    pickup_on: date
    pickup_slot: str
    pay_method: Literal["bkash", "nagad", "card", "cod"]
    expected_total: int

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        d = re.sub(r"\D", "", v.translate(_BN)).removeprefix("88")
        if not re.fullmatch(r"01[3-9]\d{8}", d):
            raise ValueError("enter an 11-digit mobile number starting with 01")
        return "+88" + d


@router.post("/orders", status_code=201)
def place(body: OrderIn, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    again = db.scalar(select(Order).where(Order.request_id == body.request_id))
    if again:
        if again.customer_id != user.id:
            raise HTTPException(409, "Request number already used.")
        return order_out(db, again, user)
    opts = _options(body)
    if body.pickup_slot not in SLOTS:
        raise HTTPException(422, "Choose a pickup time.")
    if not today() < body.pickup_on <= today() + timedelta(days=60):
        raise HTTPException(422, "Choose a pickup day from tomorrow, within 60 days.")
    q = quote(body.garment, opts, body.express, body.fit_method)
    if q["total"] != body.expected_total:
        raise HTTPException(409, "The price changed. Check the new total before ordering.")
    measurements = None
    if body.fit_method == "profile" and GARMENTS[body.garment].fields:
        if not body.profile_id:
            raise HTTPException(422, "Choose a measurement set.")
        measurements = _own_profile(db, user, body.profile_id).values
        bad = check_measurements(body.garment, measurements)
        if bad:
            raise HTTPException(422, {"code": "measurements", "message": "Check these measurements: " + ", ".join(MEASURES[k][0] for k in bad) + "."})
    due = capacity.due_date(body.garment, body.pickup_on, body.express)
    audit.lock(db)
    shops = capacity.available(db, body.zone, body.garment, due)
    if not shops:
        raise HTTPException(409, "All workshops are full for that week. Choose a later pickup day.")
    o = Order(code="SA-" + "".join(secrets.choice("23456789ABCDEFGHJKMNPQRSTUVWXYZ") for _ in range(6)), customer_id=user.id, workshop=shops[0], options=opts,
              measurements=measurements, due_on=due, lines=q["lines"], total=q["total"], wholesale=q["wholesale"], stage="placed",
              **body.model_dump(exclude={"options", "profile_id", "expected_total"}))
    o.fabric_value = min(body.fabric_value, FABRIC_COVER_CAP)
    db.add(o)
    db.flush()
    advance(db, o, "awaiting_payment" if body.pay_method != "cod" else "confirmed", user)
    db.commit()
    return order_out(db, o, user)


@router.post("/orders/{code}/design-photo")
def design_photo(code: str, photo: UploadFile = File(), user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if o.stage not in ("awaiting_payment", "confirmed", "offered"):
        raise HTTPException(409, "Work has started. Contact us to change the design.")
    o.design_photo = save_image(photo)
    db.commit()
    return order_out(db, o, user)


@router.post("/orders/{code}/sandbox-pay")
def sandbox_pay(code: str, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    """Stands in for the bKash / Nagad / SSLCommerz callback. Disabled outside the demo."""
    if not get_settings().SANDBOX:
        raise HTTPException(404, "Not found")
    o = find_order(db, user, code)
    if o.stage != "awaiting_payment":
        raise HTTPException(409, "Nothing to pay.")
    if utcnow() - o.created_at > timedelta(minutes=capacity.HOLD_MINUTES):  # the hold lapsed: find a place again
        audit.lock(db)
        shops = capacity.available(db, o.zone, o.garment, o.due_on)
        if not shops:
            raise HTTPException(409, "That week filled up while payment was waiting. Please order again with a later pickup day.")
        o.workshop = shops[0]
    money.collect(db, o)
    advance(db, o, "confirmed", user, "Demo payment")
    db.commit()
    return order_out(db, o, user)


@router.post("/orders/{code}/cancel")
def cancel(code: str, user: User = Depends(roles("customer", "ops")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if o.stage not in ("awaiting_payment", "confirmed", "offered", "accepted"):
        raise HTTPException(409, "The fabric is already with the tailor, so it cannot be cancelled here.")
    money.refund(db, o)
    advance(db, o, "cancelled", user)
    db.commit()
    return order_out(db, o, user)


class FitIn(BaseModel):
    areas: list[str] = Field(min_length=1, max_length=13)
    note: str = Field("", max_length=1000)


@router.post("/orders/{code}/fit-problem", status_code=201)
def fit_problem(code: str, body: FitIn, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if o.stage != "delivered" or utcnow() - o.delivered_at > timedelta(hours=FIT_WINDOW_HOURS):
        raise HTTPException(409, f"Free fitting help is open for {FIT_WINDOW_HOURS} hours after delivery.")
    if any(a not in MEASURES for a in body.areas):
        raise HTTPException(422, "Unknown area.")
    t = Ticket(order=o, areas=body.areas, note=body.note)
    db.add(t)
    db.flush()
    advance(db, o, "fit_issue", user, body.note[:300])
    db.commit()
    return order_out(db, o, user)


@router.post("/orders/{code}/accept-fit")
def accept_fit(code: str, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if o.stage != "delivered":
        raise HTTPException(409, "This order is not waiting for a fit check.")
    money.release(db, o)
    advance(db, o, "completed", user)
    db.commit()
    return order_out(db, o, user)


class ReviewIn(BaseModel):
    stitching: int = Field(ge=1, le=5)
    delivery: int = Field(ge=1, le=5)
    comment: str = Field("", max_length=500)


@router.post("/orders/{code}/review", status_code=201)
def review(code: str, body: ReviewIn, user: User = Depends(roles("customer")), db: Session = Depends(get_db)):
    o = find_order(db, user, code)
    if o.stage != "completed":
        raise HTTPException(409, "You can review once the order is complete.")
    if db.get(Review, o.id):
        raise HTTPException(409, "You already reviewed this order.")
    db.add(Review(order_id=o.id, workshop_id=o.workshop_id, **body.model_dump()))
    db.commit()
    return order_out(db, o, user)
