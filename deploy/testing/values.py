"""Полигон. Для сравнения обстоятельств нужны две записи, выбранные автором."""
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.common import get_session
from backend.api.routers.reports import ReportGenerateRequest, _period_bounds
from backend.api.routers.values import key, period_rows, plain, preview, save_priority
from backend.api.security import validate_twa_data
from backend.database.models import BehavioralReport

router = APIRouter()
router.post('/api/diary/{entry_id}/priority')(save_priority)
router.get('/api/values')(preview)


class Choice(BaseModel):
    model_config = ConfigDict(extra='forbid')
    id: int = Field(strict=True, gt=0)
    version: str = Field(min_length=1, max_length=40)


class Comparison(BaseModel):
    model_config = ConfigDict(extra='forbid')
    first: Choice
    second: Choice


class ValuesRequest(ReportGenerateRequest):
    comparisons: list[Comparison] = Field(default_factory=list, max_length=8)


def confirmed_pairs(rows, comparisons):
    # Не принимаем текст от клиента и не подбираем ничего за пределами периода.
    own = {row['id']: row for row in rows if key(row['value'])}
    seen = set()
    for pair in comparisons:
        ids = frozenset([pair.first.id, pair.second.id])
        if len(ids) != 2 or ids in seen:
            raise HTTPException(422, 'Выбери две разные записи и не повторяй пары.')
        seen.add(ids)
        if any(ref.id not in own or own[ref.id]['version'] != ref.version for ref in (pair.first, pair.second)):
            raise HTTPException(409, 'Записи изменились. Обнови список и выбери пару снова.')
        yield sorted((own[i] for i in ids), key=lambda row: (row['date'], row['id']))


def moment(row):
    when = row['date'].strftime('%d.%m.%Y')
    return f"**{when}** · «{plain(row['event'])}» — **{plain(row['value'])}**"


def build_report(rows, comparisons=()):
    marked = [row for row in rows if key(row['value'])]
    pairs = list(confirmed_pairs(marked, comparisons))
    if not marked:
        raise HTTPException(400, 'Отметь хотя бы один приоритет у записи.')
    counts = Counter(key(row['value']) for row in marked)
    names = {key(row['value']): plain(row['value']) for row in marked}
    if len(marked) == 1:
        lead = f"В этот момент на первом месте «{plain(marked[0]['value'])}»."
    elif max(counts.values()) == 1:
        lead = 'В каждой записи пока свой ответ.'
    else:
        high = max(counts.values())
        lead = 'Чаще всего в твоих ответах встречается ' + ', '.join(
            f'«{names[value]}»' for value, n in counts.most_common(3) if n == high
        ) + '.'
    sections = ['## Что было важнее всего', lead,
                '\n'.join(f'- «{names[v]}» — {n}' for v, n in counts.most_common())]
    if pairs:
        sections.append('## Похожие ситуации по твоему выбору')
        for first, second in pairs:
            changed = key(first['value']) != key(second['value'])
            sections.append('**Разные приоритеты**' if changed else '**Приоритет совпал**')
            sections.append(f'- {moment(first)}\n- {moment(second)}')
            sections.append('Что повлияло на разницу в твоём выборе?' if changed
                            else 'Что помогло сохранить тот же приоритет?')
    else:
        sections.extend(['## Что сравнить', 'Отметь два похожих момента в «Моих ценностях», чтобы сопоставить свой выбор.'])
    sections.extend(['## Моменты из дневника', '\n'.join('- ' + moment(row) for row in marked)])
    return '\n\n'.join(sections)


@router.post('/api/values')
async def generate(req: ValuesRequest, user: dict = Depends(validate_twa_data),
                   db: AsyncSession = Depends(get_session)):
    if req.report_type != 'values':
        raise HTTPException(400, 'Неизвестный тип отчёта.')
    start, end = _period_bounds(req.period, req.start_date, req.end_date, req.today)
    rows = await period_rows(db, user['id'], start, end)
    report = BehavioralReport(user_id=user['id'], title='Мои ценности', period_start=start,
                              period_end=end, content=build_report(rows, req.comparisons))
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return {k: getattr(report, k) for k in ('id', 'title', 'period_start', 'period_end', 'created_at', 'content', 'is_read')}
