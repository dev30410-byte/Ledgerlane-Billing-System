"""Local demonstration only. Run from the backend directory."""
import os
from pathlib import Path

if os.getenv("APP_ENV") == "production":
    raise RuntimeError("The local preview cannot run in production")
os.chdir(Path(__file__).resolve().parent)
os.environ["DATABASE_URL"] = "sqlite:///./preview.db"
from alembic import command
from alembic.config import Config

command.upgrade(Config("alembic.ini"), "head")
from app.seed import seed
seed()
from app.main import app
from fastapi.staticfiles import StaticFiles
import uvicorn

app.mount("/", StaticFiles(directory="../frontend/dist", html=True), name="web")
if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=5173)