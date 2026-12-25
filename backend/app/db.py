import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

def database_url():
    url = os.getenv("DATABASE_URL", "postgresql+psycopg://billing:billing@localhost:5432/billing")
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url

DATABASE_URL = database_url()
engine = create_engine(DATABASE_URL, pool_pre_ping=True)
Session = sessionmaker(bind=engine, expire_on_commit=False)

def db_session():
    with Session() as db:
        yield db

