from sqlalchemy import select

from backend.database.models import Result
from backend.database.patterns.dao import DataAccessObject


def result_for_points(test_id: int, points: int):
    return select(Result).where(
        Result.test_id == test_id,
        Result.range_from <= points,
        (Result.range_to >= points) | Result.range_to.is_(None),
    ).order_by(Result.id).limit(1)


class ResultDAO:
    def __init__(self, dao: DataAccessObject):
        self.dao = dao

    async def get_by_points(self, test_id: int, points: int) -> Result | None:
        async with self.dao.session.begin():
            return await self.dao.session.scalar(result_for_points(test_id, points))
