"""Старые карточки полигона находятся в отдельной таблице."""
from functools import partial

from sqlalchemy import MetaData

from backend.api.routers import talks as common
from backend.database.models import talk_table

schema = MetaData()
talks = talk_table(schema, "test_talks")
Card = common.Card
offer = partial(common.offer, talks=talks)
visible = partial(common.visible, talks=talks)
router = partial(common.router, talks=talks, same_origin=True)
