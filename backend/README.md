# FunFund Backend

FastAPI backend for FunFund with Supabase-backed Postgres and JWT auth validation.

## Run locally

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Migrations

```bash
alembic upgrade head
```
