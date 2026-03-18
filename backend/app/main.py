from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import (
    export_router,
    health_router,
    me_router,
    notifications_router,
    recurring_router,
    setup_router,
    snapshot_router,
    stats_router,
    transactions_router,
)
from app.core.config import settings

app = FastAPI(title=settings.app_name, debug=settings.debug)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(_, exc: HTTPException):
    if isinstance(exc.detail, dict) and "code" in exc.detail and "message" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)

    return JSONResponse(
        status_code=exc.status_code,
        content={"code": "HTTP_ERROR", "message": str(exc.detail), "details": None},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "code": "VALIDATION_ERROR",
            "message": "Request validation failed",
            "details": {"errors": exc.errors()},
        },
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"code": "INTERNAL_ERROR", "message": "Unexpected server error", "details": {"error": str(exc)}},
    )


app.include_router(health_router, prefix="/v1")
app.include_router(me_router, prefix="/v1")
app.include_router(notifications_router, prefix="/v1")
app.include_router(setup_router, prefix="/v1")
app.include_router(recurring_router, prefix="/v1")
app.include_router(snapshot_router, prefix="/v1")
app.include_router(transactions_router, prefix="/v1")
app.include_router(stats_router, prefix="/v1")
app.include_router(export_router, prefix="/v1")
