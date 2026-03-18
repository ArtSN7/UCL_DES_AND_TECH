# FunFund Monorepo

## Layout

- `frontend/`: React + Vite client
- `backend/`: FastAPI API + SQLAlchemy + Alembic
- `docker-compose.yml`: local full stack runtime (frontend, backend, redis, celery worker, celery beat)

## Prerequisites

- Docker Desktop
- Supabase project credentials for Auth + Postgres

## Environment Setup

1. Copy env template:

```bash
cp .env.example .env
```

2. Fill `.env` with your real Supabase values.

## Run Full Stack (Always-On Workers)

```bash
docker compose up --build
```

Services:

- Frontend: `http://localhost:8080`
- Backend health: `http://localhost:8000/v1/health`
- Redis: `localhost:6379`
- Celery worker + beat: run automatically via Docker services

## Local Dev Without Docker

Frontend:

```bash
cd frontend
npm ci
npm run dev
```

Backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Celery (optional local):

```bash
cd backend
celery -A app.workers.celery_app.celery_app worker --loglevel=info
celery -A app.workers.celery_app.celery_app beat --loglevel=info
```
