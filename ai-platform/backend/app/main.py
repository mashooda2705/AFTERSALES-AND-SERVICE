"""Personal AI Platform API."""
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import Settings, get_settings, set_settings
from .db import init_engine
from .providers.adapters import TransportFactory
from .providers.gateway import Gateway
from .routers import auth, chat, conversations, providers

logging.basicConfig(level=logging.INFO, format='{"t":"%(asctime)s","lvl":"%(levelname)s","log":"%(name)s","msg":"%(message)s"}')
log = logging.getLogger("aip")


def create_app(settings: Settings | None = None, transport: TransportFactory | None = None) -> FastAPI:
    settings = settings or get_settings()
    set_settings(settings)
    if settings.secret_key in ("dev-only-change-me", "change-me"):
        log.warning("SECRET_KEY is the default; set a long random value in .env before real use")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_engine(settings.database_url)
        yield

    app = FastAPI(title="Personal AI Platform", version="0.1.0", lifespan=lifespan)
    app.state.gateway = Gateway(settings, transport)
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=True,
                       allow_methods=["*"], allow_headers=["*"])

    @app.middleware("http")
    async def security_headers(request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        return resp

    for r in (auth.router, conversations.router, chat.router, providers.router):
        app.include_router(r)

    @app.get("/api/health")
    def health():
        return {"ok": True}

    # Serve the built frontend when present (production / docker).
    dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if dist.is_dir():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            f = dist / path
            if path and f.is_file() and dist in f.resolve().parents:
                return FileResponse(f)
            return FileResponse(dist / "index.html")

    return app


app = create_app()
