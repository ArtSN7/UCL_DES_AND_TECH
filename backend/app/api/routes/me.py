from fastapi import APIRouter, Depends

from app.auth import AuthUser, get_current_user
from app.schemas.me import MeDTO

router = APIRouter(tags=["me"])


@router.get("/me", response_model=MeDTO)
def get_me(user: AuthUser = Depends(get_current_user)) -> MeDTO:
    return MeDTO(userId=user.user_id, email=user.email)
