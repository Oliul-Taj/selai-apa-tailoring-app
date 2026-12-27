# Selai Apa v2: development plan

26 December 2026. Based on `00_assessment/Selai-Apa-commercial-assessment.md`.

## Position

Not a tailor directory with 3% commission. Selai Apa sets the price, chooses the workshop, checks quality and pays the tailor a fixed rate. A test fails the build if any garment, with or without extras, falls outside a 20 to 35% stitching margin.

## How v2 answers the known failure points

| Problem in the assessment | v2 |
|---|---|
| Wrong fit | Three ways to measure: sample dress, saved measurements with a body diagram, home visit. Catches centimetres typed as inches |
| Swapped or lost fabric | Every order has a QR bag tag; a workshop cannot start with another order's bag |
| Uneven quality | No dispatch without a photo of the finished garment and an operations check |
| Eid overbooking | Weekly places per workshop, closed days, first free date shown before the shopper fills anything in |
| Disputes | 48-hour fit window. A complaint freezes the tailor's money; result is alter, refund or close |
| Thin margin | Fixed retail and workshop price list; margin, alteration and on-time rates on the first screen, against the targets |
| Tailors with little reading | Large Bangla buttons, one next step per job, job card read aloud |

Money sits in a double-entry ledger whose entries always sum to zero. Repeated payment callbacks and payouts cannot post twice.

## Structure

```
backend/app/services   catalogue (prices, measurement checks), capacity, money, notify
backend/app/routers    shop (customer), common (order states, tracking), work (workshop, operations)
frontend/src/pages     Order, Measure, Track, Work
```

Edit prices in `services/catalogue.py`. Starting prices follow the ranges in the assessment and should be reset after the pilot.

## Interface decisions

- Crimson and ink from the 2022 logo; garment drawings are new and in the same style.
- The measuring tape is the progress bar when ordering and when tracking.
- Prices are visible before signing in. An unfinished order survives sign-in.
- Workshops never see the customer's name, phone, address or price.

## Not built yet

| Item | Needs |
|---|---|
| bKash, Nagad, card | Merchant account (SSLCommerz or bKash). The demo has a pretend payment button, switched off in production |
| Automatic WhatsApp and SMS | WhatsApp Business approval. Until then operations sends ready-written messages with one tap |
| Courier booking | Pathao, Steadfast or RedX account |
| Recording home-visit measurements | Next: the visiting tailor's own screen |
| Boutique (B2B) contracts, voice notes, coupons | After the pilot |
| Play Store app, Alembic migrations, Redis | Next engineering phase. The site installs from the browser |

## Before taking real orders

1. Trade licence, BIN, and written terms for fabric damage. The app promises cover up to 20,000 taka: change `FABRIC_COVER_CAP` if that is not your policy.
2. Sign 5 to 8 workshops at the listed rates.
3. Run the test suite on PostgreSQL (only SQLite has been tested) and get a security test.
4. Pilot 150 orders and compare the three rates on the Today screen with the goals.
