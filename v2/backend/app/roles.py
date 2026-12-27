"""Who administers this product, and the staff roles they can add."""
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.accounts import User
from app.models import Workshop
from app.services.catalogue import ZONES

ADMIN = "ops"
STAFF: dict[str, dict] = {
    "tailor": {"en": "Workshop", "bn": "দর্জি", "scope_en": "Area", "scope_bn": "এলাকা"},
    "ops": {"en": "Operations", "bn": "অপারেশন", "scope_en": None, "scope_bn": None},
}


def after_create(db: Session, user: User) -> None:
    """A new tailor gets a workshop. It starts with simple garments; operations widens the list."""
    if user.role == "tailor":
        zone = next((k for k, (en, bn) in ZONES.items() if user.scope.lower() in (k, en.lower(), bn)), None)
        if not zone:
            raise HTTPException(422, "Area must be one of: " + ", ".join(z[0] for z in ZONES.values()) + ".")
        db.add(Workshop(owner_id=user.id, name=user.full_name, zone=zone, skills=["kameez", "alteration"], weekly_cap=8, closed_dates=[]))
