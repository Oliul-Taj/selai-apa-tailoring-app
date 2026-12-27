from __future__ import annotations

import json
from datetime import date, datetime
from typing import Optional

from sqlalchemy import JSON, Boolean, Date, ForeignKey, Integer, String, Text, TypeDecorator
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.crypto import EncryptedText, decrypt, encrypt
from app.core.database import Base, UTCDateTime, new_id, utcnow




class EncryptedJSON(TypeDecorator):
    """Body measurements are personal: stored AES-256-GCM encrypted."""

    impl = Text
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else encrypt(json.dumps(value))

    def process_result_value(self, value, dialect):
        return None if value is None else json.loads(decrypt(value))


class Workshop(Base):
    __tablename__ = "workshops"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    zone: Mapped[str] = mapped_column(String(40), index=True)
    skills: Mapped[list] = mapped_column(JSON)  # garment ids
    weekly_cap: Mapped[int] = mapped_column(Integer, default=12)
    closed_dates: Mapped[list] = mapped_column(JSON, default=list)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Profile(Base):
    """A saved measurement set. One account can keep several (self, mother, daughter)."""

    __tablename__ = "measurement_profiles"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    label: Mapped[str] = mapped_column(EncryptedText)
    values: Mapped[dict] = mapped_column(EncryptedJSON)  # inches
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    request_id: Mapped[str] = mapped_column(String(40), unique=True)
    customer_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    workshop_id: Mapped[Optional[str]] = mapped_column(ForeignKey("workshops.id"), index=True)
    garment: Mapped[str] = mapped_column(String(30))
    options: Mapped[list] = mapped_column(JSON)
    express: Mapped[bool] = mapped_column(Boolean, default=False)
    fit_method: Mapped[str] = mapped_column(String(10))  # sample | profile | visit
    measurements: Mapped[Optional[dict]] = mapped_column(EncryptedJSON)  # copy at order time
    fabric_note: Mapped[str] = mapped_column(String(300), default="")
    fabric_value: Mapped[int] = mapped_column(Integer, default=0)
    instructions: Mapped[str] = mapped_column(Text, default="")
    design_photo: Mapped[Optional[str]] = mapped_column(String(60))
    qc_photo: Mapped[Optional[str]] = mapped_column(String(60))
    zone: Mapped[str] = mapped_column(String(40))
    address: Mapped[str] = mapped_column(EncryptedText)
    phone: Mapped[str] = mapped_column(EncryptedText)
    pickup_on: Mapped[date] = mapped_column(Date)
    pickup_slot: Mapped[str] = mapped_column(String(10))
    due_on: Mapped[date] = mapped_column(Date, index=True)
    lines: Mapped[list] = mapped_column(JSON)  # price breakdown shown at checkout
    total: Mapped[int] = mapped_column(Integer)
    wholesale: Mapped[int] = mapped_column(Integer)
    stage: Mapped[str] = mapped_column(String(20), index=True)
    paid: Mapped[bool] = mapped_column(Boolean, default=False)
    pay_method: Mapped[str] = mapped_column(String(10))
    delivered_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    workshop: Mapped[Optional[Workshop]] = relationship()


class OrderEvent(Base):
    __tablename__ = "order_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    stage: Mapped[str] = mapped_column(String(20))
    note: Mapped[str] = mapped_column(String(300), default="")
    by: Mapped[str] = mapped_column(String(160))
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Ledger(Base):
    """Double-entry: every transaction's entries sum to zero. Amounts in whole taka."""

    __tablename__ = "ledger"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tx: Mapped[str] = mapped_column(String(60), index=True)
    order_id: Mapped[Optional[str]] = mapped_column(ForeignKey("orders.id"), index=True)
    account: Mapped[str] = mapped_column(String(60), index=True)  # gateway, escrow, workshop:<id>, revenue, ...
    amount: Mapped[int] = mapped_column(Integer)
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Ticket(Base):
    """Fit problems. Opening one freezes the tailor's payout."""

    __tablename__ = "tickets"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), index=True)
    areas: Mapped[list] = mapped_column(JSON)
    note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(12), default="open")  # open | altering | resolved
    outcome: Mapped[Optional[str]] = mapped_column(String(12))  # alter | refund | reject
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    order: Mapped[Order] = relationship()


class Review(Base):
    __tablename__ = "reviews"
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    workshop_id: Mapped[str] = mapped_column(ForeignKey("workshops.id"), index=True)
    stitching: Mapped[int] = mapped_column(Integer)
    delivery: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(String(500), default="")
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
