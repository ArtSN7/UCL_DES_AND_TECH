from dataclasses import dataclass

import jwt
import requests
from fastapi import HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings


security = HTTPBearer(auto_error=False)
_jwk_client = jwt.PyJWKClient(settings.supabase_jwks_url) if settings.supabase_jwks_url else None


@dataclass
class AuthUser:
    user_id: str
    email: str | None


def _unauthorized(message: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"code": "AUTH_INVALID", "message": message, "details": None},
    )


def _decode_with_jwks(token: str) -> dict:
    if _jwk_client is None:
        raise RuntimeError("JWKS client not configured")

    signing_key = _jwk_client.get_signing_key_from_jwt(token)
    decode_kwargs: dict = {
        "key": signing_key.key,
        "algorithms": ["RS256", "ES256"],
    }
    if settings.supabase_audience:
        decode_kwargs["audience"] = settings.supabase_audience
    if settings.supabase_issuer:
        decode_kwargs["issuer"] = settings.supabase_issuer
    return jwt.decode(token, **decode_kwargs)


def _decode_with_shared_secret(token: str) -> dict:
    if not settings.supabase_jwt_secret:
        raise RuntimeError("Shared JWT secret not configured")

    decode_kwargs: dict = {
        "key": settings.supabase_jwt_secret,
        "algorithms": ["HS256"],
    }
    if settings.supabase_audience:
        decode_kwargs["audience"] = settings.supabase_audience
    if settings.supabase_issuer:
        decode_kwargs["issuer"] = settings.supabase_issuer
    return jwt.decode(token, **decode_kwargs)


def _verify_with_auth_server(token: str) -> dict:
    if not settings.supabase_url:
        raise RuntimeError("SUPABASE_URL not configured")

    api_key = settings.supabase_anon_key or settings.vite_supabase_anon_key
    if not api_key:
        raise RuntimeError("Supabase anon key not configured for Auth API fallback")

    base = settings.supabase_url.rstrip("/")
    response = requests.get(
        f"{base}/auth/v1/user",
        headers={
            "Authorization": f"Bearer {token}",
            "apikey": api_key,
        },
        timeout=6,
    )
    if response.status_code != 200:
        raise RuntimeError(f"Auth server rejected token ({response.status_code})")

    payload = response.json()
    if "sub" not in payload and payload.get("id"):
        payload["sub"] = payload["id"]
    return payload


def verify_token(token: str) -> dict:
    try:
        header = jwt.get_unverified_header(token)
    except Exception as exc:  # noqa: BLE001
        raise _unauthorized("Invalid or expired token") from exc

    alg = str(header.get("alg", "")).upper()
    if alg.startswith("HS"):
        verifiers = (_decode_with_shared_secret, _verify_with_auth_server, _decode_with_jwks)
    else:
        verifiers = (_decode_with_jwks, _decode_with_shared_secret, _verify_with_auth_server)

    for verifier in verifiers:
        try:
            return verifier(token)
        except Exception:  # noqa: BLE001
            continue

    raise _unauthorized("Invalid or expired token")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Security(security),
) -> AuthUser:
    if credentials is None:
        raise _unauthorized("Missing bearer token")

    payload = verify_token(credentials.credentials)
    sub = payload.get("sub")
    if not sub:
        raise _unauthorized("Token missing subject")

    return AuthUser(user_id=sub, email=payload.get("email"))
