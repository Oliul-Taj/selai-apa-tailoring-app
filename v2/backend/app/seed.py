from __future__ import annotations

import io
import random
from datetime import timedelta

from PIL import Image, ImageDraw
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.accounts import Tenant, User
from app.core.bootstrap import demo_users, ensure_admin
from app.core.config import get_settings
from app.core.database import new_id, utcnow
from app.models import Order, Profile, Review, Ticket, Workshop
from app.routers.common import advance, today
from app.services import capacity, money
from app.services.catalogue import GARMENTS, quote

SANDBOX_PASSWORD = "SelaiV2!2026"
SANDBOX_ACCOUNTS = [
    {"email": "customer@selaiapa.demo", "label_en": "Customer", "label_bn": "ক্রেতা"},
    {"email": "tailor@selaiapa.demo", "label_en": "Workshop", "label_bn": "দর্জি"},
    {"email": "ops@selaiapa.demo", "label_en": "Operations", "label_bn": "অপারেশন"},
]
_PEOPLE = {"customer@selaiapa.demo": {"full_name": "Nusrat Jahan", "role": "customer", "lang": "bn"},
           "tailor@selaiapa.demo": {"full_name": "Rina Akter", "role": "tailor", "lang": "bn"},
           "ops@selaiapa.demo": {"full_name": "Rajib Haseen", "role": "ops"}}
_ALL = list(GARMENTS)
MEASURE = {"bust": 36, "underbust": 31, "waist": 30, "hip": 39, "shoulder": 14.5, "sleeve": 11, "armhole": 17, "length": 40, "neck_front": 6.5,
           "neck_back": 3, "salwar_length": 38, "ankle": 14, "skirt_length": 41}


def _photo(color: tuple[int, int, int]) -> str:
    """A plain drawn kameez so the demo has a QC picture without using anyone's photo."""
    im = Image.new("RGB", (900, 1100), (238, 232, 228))
    d = ImageDraw.Draw(im)
    d.polygon([(330, 170), (400, 150), (450, 260), (500, 150), (570, 170), (740, 420), (650, 480), (590, 380), (640, 980), (260, 980), (310, 380), (250, 480), (160, 420)], fill=color)
    d.line([(450, 260), (450, 980)], fill=tuple(int(c * .75) for c in color), width=4)
    name = f"{new_id()}.jpg"
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=85)
    (get_settings().UPLOAD_DIR / name).write_bytes(buf.getvalue())
    return name


def seed(db: Session) -> None:
    ensure_admin(db, "ops", "Selai Apa")
    if not get_settings().SANDBOX or db.scalar(select(User.id).limit(1)):
        return
    rng, now, day = random.Random(7), utcnow(), today()
    tenant = Tenant(name="Selai Apa")
    db.add(tenant)
    db.flush()
    u = demo_users(db, tenant.id, SANDBOX_ACCOUNTS, SANDBOX_PASSWORD, _PEOPLE)
    cust, ops = u["customer@selaiapa.demo"], u["ops@selaiapa.demo"]
    shops = [Workshop(owner_id=u["tailor@selaiapa.demo"].id, name="Rina Apa Tailors", zone="uttara", skills=_ALL, weekly_cap=12, closed_dates=[])]
    for i, (name, zone, skills, cap) in enumerate([("Dhanmondi Ladies Tailors", "dhanmondi", ["kameez", "blouse", "gown", "alteration"], 10), ("Mirpur Stitch House", "mirpur", ["kameez", "alteration"], 14),
                                                   ("Banani Bridal Studio", "gulshan", ["blouse", "gown", "lehenga", "bridal"], 12)]):
        o = User(tenant_id=tenant.id, email=f"workshop{i + 2}@selaiapa.demo", password_hash=u["tailor@selaiapa.demo"].password_hash, full_name=name, role="tailor")
        db.add(o)
        db.flush()
        shops.append(Workshop(owner_id=o.id, name=name, zone=zone, skills=skills, weekly_cap=cap, closed_dates=[]))
    db.add_all(shops)
    db.add_all([Profile(user_id=cust.id, label="আমার মাপ", values=MEASURE), Profile(user_id=cust.id, label="আম্মু", values={**MEASURE, "bust": 40, "waist": 36, "hip": 43, "length": 42})])
    db.flush()

    path = ["offered", "accepted", "received", "cutting", "stitching", "qc", "ready", "delivered", "completed"]
    plan = [("kameez", 0, "completed", -24), ("blouse", 1, "completed", -20), ("kameez", 0, "completed", -17), ("gown", 1, "completed", -22), ("kameez", 2, "completed", -14), ("lehenga", 3, "completed", -28),
            ("blouse", 0, "completed", -12), ("kameez", 0, "delivered", -6), ("blouse", 0, "delivered", -7), ("gown", 0, "qc", -8), ("kameez", 0, "stitching", -7), ("blouse", 0, "cutting", -3), ("kameez", 0, "accepted", 1),
            ("blouse", 0, "offered", 2), ("bridal", 3, "stitching", -9), ("kameez", 2, "confirmed", 1), ("alteration", 1, "confirmed", 1)]
    for i, (g, w, stage, start) in enumerate(plan):
        opts = [x for x in GARMENTS[g].options if x != "embroidery" and rng.random() < .4]
        q, pick = quote(g, opts, False, "sample"), day + timedelta(days=start)
        o = Order(code=f"SA-DEM{i + 10}X", request_id=new_id(), customer_id=cust.id, workshop=shops[w], garment=g, options=opts, fit_method="profile" if i % 3 == 0 and GARMENTS[g].fields else "sample",
                  measurements=MEASURE if i % 3 == 0 and GARMENTS[g].fields else None, fabric_note="Cotton, with matching thread", fabric_value=1500,
                  instructions="হাতা একটু ঢিলা হবে। সামনের বোতাম তিনটি।" if i % 2 else "", zone=shops[w].zone, address="House 12, Road 7, Sector 7, Uttara, Dhaka", phone="+8801711000222",
                  pickup_on=pick, pickup_slot="morning", due_on=capacity.due_date(g, pick, False), lines=q["lines"], total=q["total"], wholesale=q["wholesale"], stage="placed", pay_method=["bkash", "nagad", "cod"][i % 3],
                  created_at=now + timedelta(days=min(start, 0) - 1, minutes=i))
        db.add(o)
        db.flush()
        if o.pay_method != "cod":
            money.collect(db, o)
        for s in ["confirmed", *(path[:path.index(stage) + 1] if stage in path else [])]:
            if s == "qc":
                o.qc_photo = _photo([(150, 24, 40), (34, 84, 110), (176, 120, 30)][i % 3])
            if s == "delivered":
                o.delivered_at = now - timedelta(hours=10) if stage == "delivered" else now + timedelta(days=start + GARMENTS[g].days + (1 if i == 3 else 0))
                if not o.paid:
                    money.collect(db, o)
            advance(db, o, s, ops)
        if stage == "completed":
            money.release(db, o)
            db.add(Review(order_id=o.id, workshop_id=o.workshop_id, stitching=5 if i % 3 else 4, delivery=4, comment=""))
        if i == 8:
            db.add(Ticket(order_id=o.id, areas=["sleeve", "armhole"], note="ডান হাতা টাইট লাগছে।"))
            advance(db, o, "fit_issue", cust, "ডান হাতা টাইট লাগছে।")
    db.commit()
