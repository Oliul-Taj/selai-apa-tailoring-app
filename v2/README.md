# Selai Apa (সেলাই আপা) v2

<p align="center">
  <img src="../assets/selai-apa-logo.gif" width="240" alt="Selai Apa logo">
</p>

Managed tailoring: fixed prices, saved measurements, bag-tag tracking, photo quality check and escrowed payouts. The earlier prototype is not included in this repository. Scope and design: [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md).

## Run

```bash
./setup.sh
```

Needs Python 3.11+, Node 20+ and internet. Every start installs fresh packages (a minute or two). Ctrl+C, or closing the terminal, stops the app and deletes the packages and download cache. Your database in `backend/data` is kept. Open http://127.0.0.1:5175 (API docs: http://127.0.0.1:8002/api/v1/docs).

Demo accounts are in the sign-in window (password `SelaiV2!2026`).

| Role | Email | Try this |
|---|---|---|
| Customer | customer@selaiapa.demo | Order a blouse, approve a delivered one, report a fit problem |
| Workshop | tailor@selaiapa.demo | Accept a job, listen to the job card, add the finished photo |
| Operations | ops@selaiapa.demo | Assign, print a bag tag, check quality, handle a fit ticket |

One order through all three: order and pay as customer, assign as operations, work through it as the tailor, approve and deliver as operations, accept the fit as customer. The tailor's balance then goes up.

## Development setup that keeps the packages

`setup.sh` is meant for trying the app: it deletes the installed packages when it stops. For development, install once and keep the packages:

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --port 8002 --reload

cd ../frontend
npm ci
npm run dev
```

Environment variables are listed in [backend/.env.example](backend/.env.example). The backend reads them from the environment; it does not load a `.env` file by itself.

## Database migrations

The backend uses Alembic. On startup it upgrades the database to the latest migration. A database created by an older version (tables but no `alembic_version`) gets any missing tables and is marked as up to date.

```bash
cd backend
.venv/bin/alembic upgrade head                              # apply migrations
.venv/bin/alembic revision --autogenerate -m "describe it"   # after changing models
.venv/bin/alembic check                                     # fails if models and migrations differ
```

## Test and checks

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt ruff
.venv/bin/python -m pytest -q
.venv/bin/ruff check .

cd ../frontend
npm ci
npm run lint
npm run format:check
npm run build
```

## Production

`docker compose up --build` with `POSTGRES_PASSWORD`, `SELAI_JWT_SECRET`, `SELAI_FIELD_ENCRYPTION_KEY`, `SELAI_SIGNING_SECRET` (32+ characters each), and for the first run `SELAI_ADMIN_EMAIL` / `SELAI_ADMIN_PASSWORD`. Add workshops from the Team page, then set their garments under Workshops. Call `POST /api/v1/ops/release-due` hourly to close finished fit windows. Put HTTPS in front.

Without the demo setting only cash on delivery can be completed: online payment needs a gateway first.

**Back up `SELAI_FIELD_ENCRYPTION_KEY`.** Measurements, addresses and phone numbers cannot be read without it.
