"""RouterFace API. Zagon: uvicorn app.main:app --reload"""
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import settings
from .db import Base, engine
from .routers import auth, devices

Base.metadata.create_all(bind=engine)   # ustvari tabele, če še ne obstajajo

app = FastAPI(title="RouterFace API", version="0.3.0",
              description="Upravljanje routerjev, switchev in dostopnih točk na enem mestu.")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(devices.router)


@app.get("/api/health", tags=["Sistem"])
def health():
    return {"status": "ok"}


# Če obstaja zgrajen frontend (frontend/dist), ga postrežemo kar s tega strežnika,
# tako da celotna aplikacija teče na enem naslovu: http://localhost:8000
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if DIST.is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        file = DIST / path
        if path and file.is_file() and DIST in file.resolve().parents:
            return FileResponse(file)
        return FileResponse(DIST / "index.html")
