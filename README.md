# Selai Apa (সেলাই আপা): Tailoring App Concept

![bdapps National Hackathon 2022](https://img.shields.io/badge/bdapps%20National%20Hackathon%202022-12th%20of%20450-0a66c2)
![Type](https://img.shields.io/badge/Type-UI%2FUX%20Showcase-orange)
![Status](https://img.shields.io/badge/Status-Open%20to%20Collaboration-2e7d32)

Selai Apa is an app concept for the tailoring trade in Bangladesh. Finding a reliable tailor in a new area mostly depends on word of mouth, and small tailors have no simple way to display past work. The app brings tailors and customers onto one platform: customers locate nearby shops on a map, browse portfolios and ratings, order stitching, and track delivery.

Built in October–November 2022 by Mir Oliul Pasha Taj and Md. Rajibul Haseen for the bdapps National Hackathon 2022 (Gala round, 12th of 450 teams). [Certificate](https://github.com/Oliul-Taj/Oliul-Taj/blob/main/certificates/competitive/2022-bdapps-national-hackathon-finalist.jpg)

Open to collaboration on Selai Apa. Get in touch through my [GitHub profile](https://github.com/Oliul-Taj) if you'd like to work on it.

<p align="center">
  <img src="assets/selai-apa-logo.gif" width="240" alt="Selai Apa logo">
</p>

## Status and comparison

- **Status:** Concept and local `v2` full-stack prototype; not deployed to a public URL.
- **Collaboration:** Collaboration is invited — open an issue or pull request, or reach out via my [GitHub profile](https://github.com/Oliul-Taj).
- **Comparison:** Unlike B2B garment-manufacturing marketplaces such as [Sewport](https://www.sewport.com/) or generic retail apps, Selai Apa focuses on local neighbourhood tailors in Bangladesh with per-garment measurement validation, workshop weekly capacity checks, escrow ledger accounting, and QR order tracking.
- **Measured benchmark:** Running `v2/backend/app/services/catalogue.py` (`quote` + `check_measurements`) via [`benchmarks/bench_catalogue.py`](benchmarks/bench_catalogue.py) evaluates 5,000 garment quotes and measurement validations in 24.51 ms (204.0k orders/s, 4.9 µs/order).

![Selai Apa v2 catalogue benchmark](assets/benchmark-catalogue.png)

## v2 Application (`v2/`)

A full-stack v2 implementation is in [`v2/`](v2/): a FastAPI backend and React + TypeScript frontend for managed tailoring with fixed pricing, saved measurements, bag-tag tracking, photo quality checks, and escrowed payouts across Customer, Workshop, and Operations roles.

```bash
cd v2
./setup.sh            # local dev run (or: docker compose up --build)
```

Details, demo roles, and architecture notes are in [`v2/README.md`](v2/README.md) and [`v2/DEVELOPMENT_PLAN.md`](v2/DEVELOPMENT_PLAN.md).

## Features
- Locate nearby tailor shops on a map with customer ratings
- Browse shop portfolios with photos of previous stitching work
- Filter by garment category (salwar kameez, blouse, bridal, kids)
- Place orders with measurements, upfront pricing, and pickup or delivery options
- Separate ratings for dress quality and delivery

## My part
UI and UX design of the app screens, user flow, and hackathon pitch.

## App screens
| Login | Registration | Explore | Map |
|---|---|---|---|
| ![](assets/screens/login.png) | ![](assets/screens/registration.png) | ![](assets/screens/explore.png) | ![](assets/screens/map.png) |

| Store | Shop portfolio | Product | Cart |
|---|---|---|---|
| ![](assets/screens/store.png) | ![](assets/screens/shop-portfolio.png) | ![](assets/screens/product.png) | ![](assets/screens/cart.png) |

| Store view 2 | Store view 3 | Product order 1 | Product order 2 |
|---|---|---|---|
| ![](assets/screens/store-2.png) | ![](assets/screens/store-3.png) | ![](assets/screens/product-order-1.png) | ![](assets/screens/product-order-2.png) |

| Filter | Rating | Self improvement |
|---|---|---|
| ![](assets/screens/filter.png) | ![](assets/screens/rating.png) | ![](assets/screens/self-improvement.png) |

## User flow
![User flow](assets/user-flow.png)

## Repository structure
```text
├── assets/
│   ├── selai-apa-logo.gif       # Animated stitched logo
│   ├── selai-apa-icon.png       # Transparent app icon
│   ├── logo.jpg                 # Original 2022 app logo
│   ├── user-flow.png            # End-to-end user flow diagram
│   └── screens/                 # 15 UI/UX prototype screens
├── v2/                          # FastAPI + React/TypeScript v2 application
├── .github/workflows/           # CI workflow for v2
└── README.md
```
