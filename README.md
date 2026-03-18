# FunFund Monorepo

## Layout

- `frontend/`: React + Vite web app
- `backend/`: FastAPI API + SQLAlchemy + Alembic

## Prerequisites

- Docker Desktop
- Supabase project credentials (DB URL, JWKS URL, anon key)

## Run with Docker

1. Copy `.env.example` to `.env` and fill in real Supabase values.
2. Start both services:

```bash
docker compose up --build
```

3. Open:
- Frontend: `http://localhost:8080`
- Backend health: `http://localhost:8000/v1/health`

## Local (without Docker)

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
uvicorn app.main:app --reload --port 8000
```

## Database migrations

```bash
cd backend
alembic upgrade head
```
