from datetime import datetime, timezone

from backend.database import async_session
from backend.new_year import DRAW, draw
from backend.scheduler import scheduler


@scheduler.scheduled_job("date", run_date=DRAW, misfire_grace_time=None, id="draw_2027")
async def choose_winner():
    async with async_session.begin() as session:
        await draw(session)


# При перезапуске бота после даты розыгрыша также срабатывает date с misfire_grace_time=None.
@scheduler.scheduled_job("interval", minutes=1, id="recover_draw_2027", max_instances=1)
async def recover_draw():
    if datetime.now(timezone.utc) >= DRAW:
        await choose_winner()
        scheduler.remove_job("recover_draw_2027")
