from __future__ import annotations

import io
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

from PIL import Image
from sqlalchemy import select

from app.core.database import SessionLocal, utcnow
from app.models import Ledger, Order
from app.services.capacity import week_of
from app.services.catalogue import GARMENTS, OPTIONS, check_measurements, quote
from app.seed import MEASURE

API = "/api/v1"
C, T, O = "customer@selaiapa.demo", "tailor@selaiapa.demo", "ops@selaiapa.demo"


def jpg() -> bytes:
    b = io.BytesIO()
    Image.new("RGB", (300, 400), (150, 30, 40)).save(b, "JPEG")
    return b.getvalue()


def order(client, h, **kw):
    q = {"garment": "kameez", "options": ["lining"], "express": False, "fit_method": "sample", "zone": "uttara", **{k: v for k, v in kw.items() if k in ("garment", "options", "express", "fit_method", "zone")}}
    price = client.post(f"{API}/quote", json=q, headers=h).json()
    body = {**q, "request_id": uuid.uuid4().hex, "address": "House 1, Road 2, Uttara", "phone": "01711000333", "pickup_on": price["first_pickup"], "pickup_slot": "morning",
            "pay_method": "bkash", "expected_total": price["total"], **kw}
    return client.post(f"{API}/orders", json=body, headers=h)


def step(client, h, code, stage, **kw):
    return client.post(f"{API}/orders/{code}/step", json={"stage": stage, **kw}, headers=h)


def to_delivered(client, login, **kw):
    c, t, o = login(C), login(T), login(O)
    code = order(client, c, **kw).json()["code"]
    client.post(f"{API}/orders/{code}/sandbox-pay", headers=c)
    wid = next(w["id"] for w in client.get(f"{API}/ops/workshops", headers=o).json() if w["name"] == "Rina Apa Tailors")
    assert client.post(f"{API}/orders/{code}/assign", json={"workshop_id": wid}, headers=o).status_code == 200
    for s in ("accepted", "received", "cutting", "stitching"):
        r = step(client, t, code, s, bag=code)
        assert r.status_code == 200, r.text
    client.post(f"{API}/orders/{code}/qc-photo", files={"photo": ("a.jpg", jpg(), "image/jpeg")}, headers=t)
    step(client, t, code, "qc")
    step(client, o, code, "ready")
    assert step(client, o, code, "delivered").json()["stage"] == "delivered"
    return code, wid


def ledger_sum():
    with SessionLocal() as db:
        return sum(e.amount for e in db.scalars(select(Ledger)))


def test_every_price_keeps_the_target_margin():
    for g, spec in GARMENTS.items():
        for opts in ([], list(spec.options)):
            q = quote(g, opts, False, "sample")
            assert 0.20 <= 1 - q["wholesale"] / q["stitching"] <= 0.35, (g, opts)
    assert all(p > r for _, _, p, r in OPTIONS.values())
    assert quote("lehenga", [], False, "sample")["lines"][-1]["amount"] == 0 and quote("kameez", [], False, "sample")["lines"][-1]["amount"] == 130


def test_measurement_checks():
    assert check_measurements("blouse", MEASURE) == {}
    assert check_measurements("blouse", {**MEASURE, "underbust": 38}) == {"underbust": "underbust_over_bust"}
    assert check_measurements("kameez", {**MEASURE, "bust": 91}) == {"bust": "range"}  # typed in cm
    assert week_of(date(2026, 12, 26)) == date(2026, 12, 26) and week_of(date(2027, 1, 1)) == date(2026, 12, 26)


def test_public_prices_hide_workshop_rate(client):
    assert client.get(f"{API}/catalogue").status_code == 200
    q = client.post(f"{API}/quote", json={"garment": "blouse", "options": ["padding"]}).json()
    assert q["total"] == 950 + 250 + 130 and "wholesale" not in q
    assert client.post(f"{API}/quote", json={"garment": "kameez", "options": ["padding"]}).status_code == 422
    assert client.post(f"{API}/quote", json={"garment": "bridal", "express": True}).status_code == 422


def test_signup_and_vault_privacy(client, login):
    r = client.post(f"{API}/signup", json={"full_name": "Test", "email": f"{uuid.uuid4().hex}@x.com", "password": "long-enough-1"}).json()
    other = {"Authorization": f"Bearer {r['access_token']}"}
    mine = client.get(f"{API}/profiles", headers=login(C)).json()[0]
    assert client.get(f"{API}/profiles", headers=other).json() == []
    assert client.put(f"{API}/profiles/{mine['id']}", json={"label": "x", "values": {}}, headers=other).status_code == 404
    assert client.get(f"{API}/orders/SA-DEM10X", headers=other).status_code == 404
    with SessionLocal() as db:
        raw = db.connection().exec_driver_sql('SELECT "values" FROM measurement_profiles').scalar()
    assert raw.startswith("v2gcm:")


def test_order_rules(client, login):
    h = login(C)
    a = order(client, h)
    assert a.status_code == 201 and a.json()["stage"] == "awaiting_payment"
    assert order(client, h, expected_total=1).status_code == 409
    assert order(client, h, phone="123").status_code == 422
    assert order(client, h, pickup_on=str(date.today() - timedelta(days=2))).status_code == 422
    assert order(client, h, fit_method="profile").status_code == 422
    rid = uuid.uuid4().hex
    assert order(client, h, request_id=rid).json()["code"] == order(client, h, request_id=rid).json()["code"]


def test_full_journey_and_escrow(client, login):
    c, t, o = login(C), login(T), login(O)
    code, wid = to_delivered(client, login)
    before = client.get(f"{API}/workshop", headers=t).json()["balance"]
    done = client.post(f"{API}/orders/{code}/accept-fit", headers=c).json()
    earned = client.get(f"{API}/orders/{code}", headers=t).json()["earning"]
    assert done["stage"] == "completed" and client.get(f"{API}/workshop", headers=t).json()["balance"] == before + earned
    assert client.post(f"{API}/orders/{code}/review", json={"stitching": 5, "delivery": 4}, headers=c).status_code == 201
    assert client.post(f"{API}/orders/{code}/review", json={"stitching": 1, "delivery": 1}, headers=c).status_code == 409
    pay = {"amount": earned, "reference": uuid.uuid4().hex[:10]}
    assert client.post(f"{API}/ops/workshops/{wid}/payout", json=pay, headers=o).json()["balance"] == before
    assert client.post(f"{API}/ops/workshops/{wid}/payout", json=pay, headers=o).status_code == 409
    assert client.post(f"{API}/ops/workshops/{wid}/payout", json={"amount": 10**8, "reference": "too-much"}, headers=o).status_code == 409
    assert ledger_sum() == 0


def test_job_card_hides_customer(client, login):
    code, _ = to_delivered(client, login)
    card = client.get(f"{API}/orders/{code}", headers=login(T)).json()
    assert not {"phone", "address", "total", "customer", "lines"} & set(card)


def test_guards_in_the_workshop(client, login):
    c, t, o = login(C), login(T), login(O)
    code = order(client, c, pay_method="cod").json()["code"]
    assert client.get(f"{API}/orders/{code}", headers=t).status_code == 404  # not offered yet
    wid = next(w["id"] for w in client.get(f"{API}/ops/workshops", headers=o).json() if w["name"] == "Rina Apa Tailors")
    client.post(f"{API}/orders/{code}/assign", json={"workshop_id": wid}, headers=o)
    assert step(client, t, code, "stitching").status_code == 409
    step(client, t, code, "accepted")
    assert step(client, t, code, "received", bag="SA-WRONG1").status_code == 409
    tag = client.get(f"{API}/orders/{code}/bag-tag", headers=o)
    assert "<svg" in tag.json()["qr_svg"]
    assert step(client, t, code, "received", bag=code).status_code == 200
    step(client, t, code, "cutting"), step(client, t, code, "stitching")
    assert step(client, t, code, "qc").status_code == 409  # no photo
    assert step(client, t, code, "delivered").status_code == 403
    assert client.post(f"{API}/orders/{code}/cancel", headers=c).status_code == 409


def test_fit_ticket_paths(client, login):
    c, _, o = login(C), login(T), login(O)
    code, _ = to_delivered(client, login)
    r = client.post(f"{API}/orders/{code}/fit-problem", json={"areas": ["sleeve"], "note": "tight"}, headers=c).json()
    assert r["stage"] == "fit_issue"
    assert client.post(f"{API}/orders/{code}/accept-fit", headers=c).status_code == 409
    back = client.post(f"{API}/tickets/{r['ticket']['id']}/resolve", json={"outcome": "alter", "note": "widen"}, headers=o).json()
    assert back["stage"] == "stitching" and not back["has_qc"]
    code2, _ = to_delivered(client, login)
    r2 = client.post(f"{API}/orders/{code2}/fit-problem", json={"areas": ["bust"]}, headers=c).json()
    assert client.post(f"{API}/tickets/{r2['ticket']['id']}/resolve", json={"outcome": "refund", "note": "fabric damaged"}, headers=o).json()["stage"] == "refunded"
    assert ledger_sum() == 0


def test_window_closes_by_itself(client, login):
    code, _ = to_delivered(client, login)
    assert client.post(f"{API}/ops/release-due", headers=login(O)).json()["released"] == 0
    with SessionLocal() as db:
        db.scalar(select(Order).where(Order.code == code)).delivered_at = utcnow() - timedelta(hours=49)
        db.commit()
    assert client.post(f"{API}/orders/{code}/fit-problem", json={"areas": ["bust"]}, headers=login(C)).status_code == 409
    assert client.post(f"{API}/ops/release-due", headers=login(O)).json()["released"] == 1


def test_capacity_never_overbooked(client, login):
    h = login(C)
    day = date.today() + timedelta(days=40)
    with ThreadPoolExecutor(6) as pool:
        codes = list(pool.map(lambda _: order(client, h, garment="bridal", options=[], pickup_on=str(day)).status_code, range(12)))
    assert codes.count(201) == 6 and codes.count(409) == 6  # two bridal workshops x 12 slots / 4 each


def test_cancel_refunds(client, login):
    c = login(C)
    code = order(client, c).json()["code"]
    client.post(f"{API}/orders/{code}/sandbox-pay", headers=c)
    assert client.post(f"{API}/orders/{code}/cancel", headers=c).json()["stage"] == "cancelled"
    assert ledger_sum() == 0
