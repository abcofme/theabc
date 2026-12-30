"""Изолированное пространство ссылок, ролей и вопросов стенда."""
from backend.api.common import get_session as get_session
from backend.api.routers.invitations import invitation_router as routes
from backend.api.security import validate_twa_data as validate_twa_data
from deploy.testing import talks
from deploy.testing.pair_cards import initial_role


def invitation_router():
    return routes(stand=True, cards=talks, set_role=initial_role)
