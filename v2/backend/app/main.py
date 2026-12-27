from app.core.web import create_app
from app.routers import common, shop, work
from app.seed import seed

app = create_app("Managed tailoring: fixed prices, saved measurements, bag-tag tracking, photo QC and escrowed payouts.",
                 [shop.router, common.router, work.router], seed)
