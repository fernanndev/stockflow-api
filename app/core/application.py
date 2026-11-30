from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.storage import UPLOAD_DIR
from app.core.config import settings
from app.core.demo import add_demo_guard

from app.api.routers.health import router as health_router

from app.routes.auth import router as auth_router
from app.routes.demo import router as demo_router
from app.routes.users import router as users_router
from app.routes.category import router as category_router
from app.routes.product import router as product_router
from app.routes.stock_movement import router as stock_movement_router
from app.routes.report import router as report_router
from app.routes.packaging import router as packaging_router
from app.routes.variation import router as variation_router
from app.routes.variation_type import router as variation_type_router
from app.routes.lot import router as lot_router
from app.routes.sale import router as sale_router
from app.routes.customer import router as customer_router
from app.routes.store import router as store_router
from app.routes.stores import router as stores_router


def create_app() -> FastAPI:
    app = FastAPI(
        title="StockFlow API",
        version="1.0.0",
        description="API para gerenciamento de estoque.",
        docs_url="/docs" if settings.enable_docs else None,
        redoc_url="/redoc" if settings.enable_docs else None,
        openapi_url="/openapi.json" if settings.enable_docs else None,
    )

    # added before CORS on purpose: the CORS layer must wrap it, or a blocked request would
    # reach the browser without CORS headers and look like a network error
    add_demo_guard(app)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            origin.strip()
            for origin in settings.cors_origins.split(",")
            if origin.strip()    
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"]
    )

    

    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(demo_router)
    app.include_router(users_router)
    app.include_router(category_router)
    app.include_router(product_router)
    app.include_router(stock_movement_router)
    app.include_router(report_router)
    app.include_router(packaging_router)
    app.include_router(variation_router)
    app.include_router(lot_router)
    app.include_router(sale_router)
    app.include_router(customer_router)
    app.include_router(store_router)
    app.include_router(stores_router)
    app.include_router(variation_type_router)
    

    app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

    
    return app