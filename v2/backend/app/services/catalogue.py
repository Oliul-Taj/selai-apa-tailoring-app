"""Fixed price list. Selai Apa sets the customer price and the workshop rate; prices are never typed by hand.

Starting prices follow the ranges in the assessment. ``rate`` is what the workshop earns.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Garment:
    en: str
    bn: str
    price: int
    rate: int
    days: int
    slots: int  # how much weekly capacity it uses
    options: tuple[str, ...]
    fields: tuple[str, ...]


_TOP = ("bust", "waist", "hip", "shoulder", "sleeve", "armhole", "length", "neck_front", "neck_back")
GARMENTS: dict[str, Garment] = {
    "kameez": Garment("Salwar kameez", "সালোয়ার কামিজ", 750, 540, 5, 1, ("lining", "piping", "pockets", "embroidery"), (*_TOP, "salwar_length", "ankle")),
    "blouse": Garment("Saree blouse", "শাড়ির ব্লাউজ", 950, 690, 5, 1, ("lining", "padding", "piping", "back_design", "embroidery"), ("bust", "underbust", "waist", "shoulder", "sleeve", "armhole", "length", "neck_front", "neck_back")),
    "gown": Garment("Gown or long dress", "গাউন", 1800, 1300, 8, 2, ("lining", "padding", "embroidery"), _TOP),
    "lehenga": Garment("Lehenga set", "লেহেঙ্গা সেট", 3200, 2300, 12, 3, ("lining", "padding", "back_design", "embroidery"), (*_TOP, "skirt_length")),
    "bridal": Garment("Bridal outfit", "বিয়ের পোশাক", 4500, 3250, 18, 4, ("lining", "padding", "back_design", "embroidery"), (*_TOP, "skirt_length")),
    "alteration": Garment("Alteration", "ফিটিং ঠিক করা", 300, 200, 3, 1, (), ()),
}
OPTIONS: dict[str, tuple[str, str, int, int]] = {  # en, bn, price, rate
    "lining": ("Lining", "ইনার বা আস্তর", 200, 140), "piping": ("Piping", "পাইপিং", 120, 85), "pockets": ("Pockets", "পকেট", 80, 55),
    "padding": ("Padding", "প্যাডিং", 250, 180), "back_design": ("Back design with ties", "পিঠের নকশা ও ফিতা", 300, 215),
    "embroidery": ("Hand embroidery", "হাতের কাজ", 900, 680),
}
MEASURES: dict[str, tuple[str, str, float, float, str, str]] = {  # en, bn, min, max (inches), how en, how bn
    "bust": ("Bust", "বুক", 24, 60, "Around the fullest part, tape level", "সবচেয়ে চওড়া অংশ ঘিরে, ফিতা সোজা রেখে"),
    "underbust": ("Under bust", "বুকের নিচে", 22, 54, "Around the ribs, just below the bust", "বুকের ঠিক নিচে পাঁজর ঘিরে"),
    "waist": ("Waist", "কোমর", 20, 58, "Around the narrowest part", "সবচেয়ে সরু অংশ ঘিরে"),
    "hip": ("Hip", "হিপ", 26, 64, "Around the widest part, feet together", "পা জোড়া রেখে সবচেয়ে চওড়া অংশ ঘিরে"),
    "shoulder": ("Shoulder", "কাঁধ", 10, 22, "Bone to bone, across the back", "পিঠের দিক দিয়ে এক কাঁধের হাড় থেকে অন্যটি"),
    "sleeve": ("Sleeve length", "হাতার লম্বা", 0, 28, "From shoulder bone to where the sleeve ends", "কাঁধের হাড় থেকে হাতা যেখানে শেষ"),
    "armhole": ("Armhole", "বগলের ঘের", 11, 26, "Around the arm at the shoulder, loosely", "কাঁধের কাছে বাহু ঘিরে, একটু ঢিলা"),
    "length": ("Length", "লম্বা", 10, 64, "From shoulder top to where it should end", "কাঁধের ওপর থেকে যেখানে শেষ হবে"),
    "neck_front": ("Front neck depth", "সামনের গলা", 2, 12, "From shoulder top down to the neckline", "কাঁধের ওপর থেকে গলার নিচ পর্যন্ত"),
    "neck_back": ("Back neck depth", "পেছনের গলা", 0.5, 16, "From shoulder top down the back", "কাঁধের ওপর থেকে পিঠের গলা পর্যন্ত"),
    "salwar_length": ("Salwar length", "সালোয়ারের লম্বা", 24, 48, "From waist to ankle", "কোমর থেকে গোড়ালি"),
    "ankle": ("Salwar opening", "সালোয়ারের মুহুরি", 8, 30, "Around the foot opening", "পায়ের মুখের ঘের"),
    "skirt_length": ("Skirt length", "স্কার্টের লম্বা", 28, 50, "From waist to floor, wearing your heels", "হিল পরে কোমর থেকে মেঝে"),
}
ZONES = {"uttara": ("Uttara", "উত্তরা"), "dhanmondi": ("Dhanmondi", "ধানমন্ডি"), "mirpur": ("Mirpur", "মিরপুর"), "gulshan": ("Gulshan / Banani", "গুলশান / বনানী")}
SLOTS = {"morning": ("10 am to 1 pm", "সকাল ১০টা থেকে ১টা"), "afternoon": ("2 pm to 5 pm", "দুপুর ২টা থেকে ৫টা"), "evening": ("6 pm to 9 pm", "সন্ধ্যা ৬টা থেকে ৯টা")}
DELIVERY_FEE, FREE_DELIVERY_OVER, VISIT_FEE, EXPRESS_FEE, EXPRESS_RATE = 130, 2000, 300, 350, 230
EXPRESS_DAYS, FIT_WINDOW_HOURS, FABRIC_COVER_CAP = 2, 48, 20_000


def quote(garment: str, options: list[str], express: bool, fit_method: str) -> dict:
    g = GARMENTS[garment]
    lines = [{"id": garment, "en": g.en, "bn": g.bn, "amount": g.price}]
    rate = g.rate
    for o in options:
        en, bn, price, r = OPTIONS[o]
        lines.append({"id": o, "en": en, "bn": bn, "amount": price})
        rate += r
    if express:
        lines.append({"id": "express", "en": "Express, 48 hours", "bn": "এক্সপ্রেস, ৪৮ ঘণ্টা", "amount": EXPRESS_FEE})
        rate += EXPRESS_RATE
    stitching = sum(x["amount"] for x in lines)
    if fit_method == "visit":
        lines.append({"id": "visit", "en": "Tailor visits to measure", "bn": "বাসায় এসে মাপ নেওয়া", "amount": VISIT_FEE})
    lines.append({"id": "delivery", "en": "Pickup and delivery", "bn": "আনা ও পৌঁছে দেওয়া", "amount": 0 if stitching >= FREE_DELIVERY_OVER else DELIVERY_FEE})
    return {"lines": lines, "total": sum(x["amount"] for x in lines), "wholesale": rate, "stitching": stitching}


def check_measurements(garment: str, values: dict) -> dict[str, str]:
    """Range checks plus the mix-ups that ruin garments. Returns {field: problem}."""
    bad: dict[str, str] = {}
    for f in GARMENTS[garment].fields:
        v = values.get(f)
        if not isinstance(v, (int, float)) or isinstance(v, bool):
            bad[f] = "missing"
        elif not MEASURES[f][2] <= v <= MEASURES[f][3]:
            bad[f] = "range"
    if not bad:
        if values.get("underbust", 0) and values["underbust"] >= values["bust"]:
            bad["underbust"] = "underbust_over_bust"
        if values.get("waist") and values.get("hip") and values["waist"] > values["hip"] + 8:
            bad["waist"] = "waist_over_hip"
    return bad
