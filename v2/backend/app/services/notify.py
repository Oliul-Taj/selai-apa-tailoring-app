"""Customer messages. Ops send them with one tap from WhatsApp until the Business API is approved."""
from __future__ import annotations

from urllib.parse import quote

TEXT = {
    "confirmed": "সেলাই আপা: অর্ডার {code} নিশ্চিত হয়েছে। {pickup} তারিখে কাপড় নিতে আসব।",
    "received": "সেলাই আপা: {code} এর কাপড় দর্জির হাতে পৌঁছেছে। ডেলিভারি {due}।",
    "ready": "সেলাই আপা: {code} তৈরি ও মান যাচাই শেষ। শিগগির পৌঁছে যাবে।",
    "delivered": "সেলাই আপা: {code} পৌঁছেছে। পরে দেখুন। ফিটিংয়ে সমস্যা হলে ৪৮ ঘণ্টার মধ্যে অ্যাপে জানান, বিনা খরচে ঠিক করে দেব।",
}


def whatsapp_link(o) -> str | None:
    body = TEXT.get(o.stage)
    if not body:
        return None
    phone = "".join(c for c in o.phone if c.isdigit())
    return f"https://wa.me/{phone}?text={quote(body.format(code=o.code, pickup=o.pickup_on.strftime('%d/%m'), due=o.due_on.strftime('%d/%m')))}"
