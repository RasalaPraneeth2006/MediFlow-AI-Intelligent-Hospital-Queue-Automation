import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.errors import install_error_handlers
from app.routers import admin, ai, auth, clinical, patient, platform, public, reception

logger = logging.getLogger("mediflow.access")

API_PREFIX = "/api/v1"


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(
        title="MediFlow AI API",
        version=s.version,
        description="OPD operations platform. Demo mode: all data is synthetic; AI output is advisory only.",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID", "X-Demo-Mode"],
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex
        request.state.request_id = request_id[:40]
        start = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-ID"] = request.state.request_id
        if s.demo_mode:
            response.headers["X-Demo-Mode"] = "true"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Cache-Control"] = "no-store"
        # Path + status only: no query strings or bodies, which may hold patient data.
        logger.info(
            "%s %s %s %.1fms rid=%s",
            request.method,
            request.url.path,
            response.status_code,
            (time.perf_counter() - start) * 1000,
            request.state.request_id,
        )
        return response

    install_error_handlers(app)
    for r in (
        public.router,
        auth.router,
        patient.router,
        ai.router,
        reception.router,
        clinical.router,
        admin.router,
        admin.support_router,
        platform.router,
    ):
        app.include_router(r, prefix=API_PREFIX)
    return app


app = create_app()
