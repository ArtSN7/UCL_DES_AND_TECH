from pydantic import BaseModel


class ApiError(BaseModel):
    code: str
    message: str
    details: dict | None = None
