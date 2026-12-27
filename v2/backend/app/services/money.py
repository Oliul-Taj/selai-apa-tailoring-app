"""Escrow on a double-entry ledger. A tailor is paid only after the fit window closes without a ticket."""
from __future__ import annotations

from collections import defaultdict

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Ledger, Order


def post(db: Session, tx: str, order: Order | None, *entries: tuple[str, int]) -> bool:
    """Idempotent by ``tx``. Positive = money into the account."""
    if sum(a for _, a in entries) != 0:
        raise ValueError("ledger entries must sum to zero")
    if db.scalar(select(Ledger.id).where(Ledger.tx == tx).limit(1)):
        return False
    db.add_all(Ledger(tx=tx, order_id=order.id if order else None, account=a, amount=v) for a, v in entries if v)
    db.flush()
    return True


def collect(db: Session, o: Order) -> None:
    post(db, f"collect:{o.id}", o, (f"in:{o.pay_method}", -o.total), ("escrow", o.total))
    o.paid = True


def release(db: Session, o: Order) -> None:
    post(db, f"release:{o.id}", o, ("escrow", -o.total), (f"workshop:{o.workshop_id}", o.wholesale), ("revenue", o.total - o.wholesale))


def refund(db: Session, o: Order) -> None:
    if o.paid:
        post(db, f"refund:{o.id}", o, ("escrow", -o.total), (f"in:{o.pay_method}", o.total))


def balance(db: Session, account: str) -> int:
    return db.scalar(select(func.coalesce(func.sum(Ledger.amount), 0)).where(Ledger.account == account))


def balances(db: Session) -> dict[str, int]:
    out: dict[str, int] = defaultdict(int)
    for a, v in db.execute(select(Ledger.account, func.sum(Ledger.amount)).group_by(Ledger.account)):
        out[a] = v
    return dict(out)
