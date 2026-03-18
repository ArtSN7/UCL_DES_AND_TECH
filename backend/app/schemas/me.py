from pydantic import BaseModel


class MeDTO(BaseModel):
    userId: str
    email: str | None = None
