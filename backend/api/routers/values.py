"""Личный отчёт «Мои ценности». Используем прямые ответы, без отправки записей модели."""
import re
from collections import Counter, defaultdict
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.ai_jobs import has_active_ai_job
from backend.api.common import get_session
from backend.api.routers.diary import _entry_for_addition, _serialize_diary_entry
from backend.api.routers.reports import MAX_REPORT_ENTRIES, ReportGenerateRequest, _period_bounds, _period_entries
from backend.api.security import validate_twa_data
from backend.database.models import BehavioralReport, DiaryEntry

router = APIRouter()
# Извлекаем только слова самого человека при прямом указании на приоритет.
EXPLICIT = re.compile(
    r'(?:^|[.!;,\n]\s*)(?:(?:в тот момент|тогда|сейчас|сегодня)\s+)?'
    r'(?:(?:для меня|мне)\s+(?:был[оаи]?\s+)?(?:важнее всего|главное|важно|важна|важен)'
    r'|(?:мой|главный|мой главный) приоритет|на первом месте (?:у меня|для меня))'
    r'\b(?:\s+(?:был[оаи]?|оказал[оаи]?сь))?[\s,.:—–-]+([^.!?;\n]+)(?=[.!;\n]|$)', re.I,
)
TOPICS = (
    ('Просьба', 'попрос|просил|просит|просьб|просят'),
    ('Спор', 'поспор|ссор|спорил|спорила|конфликт'),
    ('Работа', 'работ|коллег|совещани|проект|начальни'),
    ('Близкие', 'семь[яиею]|ребён|родител|мам[ауоеы]|пап[ауоеы]|друз'),
    ('Отдых', 'прогулк|гулял|отдых|сон\\b|выходн'),
)


class Priority(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra='forbid')
    version: str = Field(max_length=40)
    value: str = Field(max_length=180)
    topic: str = Field(max_length=45)


def describe(entry):
    journey = entry.journey or {}
    saved = journey.get('priority')
    text = '\n'.join(filter(None, (entry.event, entry.reaction, entry.addition)))
    match = EXPLICIT.search(text) if saved is None else None
    explicit = match[1].strip() if match and len(match[1]) <= 180 else ''
    if not explicit and not saved and 'какие были приоритеты?' in journey.get('dialogue', ''):
        # Короткий прямой ответ на вопрос из недельной шкалы.
        if 0 < len(entry.event) <= 100 and not entry.event.endswith('?'):
            explicit = entry.event
    topic = next((name for name, pattern in TOPICS if re.search(r'\b(?:' + pattern + ')', text, re.I)), '')
    return dict(id=entry.id, date=entry.date, version=entry.updated_at.isoformat(),
                event=' '.join(entry.event.split())[:130], value=saved['value'] if saved else explicit,
                topic=saved['topic'] if saved else topic, automatic=bool(explicit))


@router.post('/api/diary/{entry_id}/priority')
async def save_priority(entry_id: int, data: Priority, user: dict = Depends(validate_twa_data),
                        db: AsyncSession = Depends(get_session)):
    entry = await _entry_for_addition(db, user['id'], entry_id)
    if entry.updated_at.isoformat() != data.version or has_active_ai_job(user['id']):
        raise HTTPException(409, 'Запись обновляется. Открой её ещё раз.')
    # Пустая отметка исключает даже автоматически найденную фразу.
    entry.journey = {**(entry.journey or {}), 'priority': {'value': data.value, 'topic': data.topic}}
    await db.commit()
    await db.refresh(entry)
    return _serialize_diary_entry(entry)


async def period_rows(db, owner, start, end):
    q = _period_entries(select(DiaryEntry), owner, start, end).order_by(DiaryEntry.date.desc(), DiaryEntry.id.desc())
    entries = (await db.scalars(q.limit(MAX_REPORT_ENTRIES + 1))).all()
    if len(entries) > MAX_REPORT_ENTRIES:
        raise HTTPException(413, 'Слишком много записей. Выбери более короткий период.')
    return [describe(e) for e in entries if e.portrait_match_score is None or e.portrait_match_score >= 0]


@router.get('/api/values')
async def preview(period: str = 'all', start_date: date | None = None, end_date: date | None = None,
                  today: date | None = None, entry_id: int | None = None, user: dict = Depends(validate_twa_data),
                  db: AsyncSession = Depends(get_session)):
    if entry_id is not None:
        entry = await db.scalar(select(DiaryEntry).where(DiaryEntry.id == entry_id, DiaryEntry.user_id == user['id']))
        if not entry:
            raise HTTPException(404, 'Запись не найдена.')
        return describe(entry)
    return await period_rows(db, user['id'], *_period_bounds(period, start_date, end_date, today))


def plain(text):
    return re.sub(r'([\\`*_{}\[\]()<>#!|~])', r'\\\1', ' '.join(text.split()))


def key(text):
    return ' '.join(text.split()).casefold().replace('ё', 'е').strip(' .!')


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


def comparison_report(rows, comparisons=()):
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


def build_report(rows):
    """Отчёт старых клиентов, которые ещё не передают поле comparisons."""
    by_topic = defaultdict(list)
    counts, names = Counter(), {}
    moments = []
    for row in rows:
        value = key(row['value'])
        if not value:
            continue
        counts[value] += 1
        names.setdefault(value, plain(row['value']))
        when = row['date'].strftime('%d.%m.%Y')
        topic = plain(row['topic'])
        moment = f"**{when}** · «{plain(row['event'])}» — **{plain(row['value'])}**"
        moments.append(moment)
        if key(topic):
            by_topic[key(topic)].append((topic, value, moment))
    if not counts:
        raise HTTPException(400, 'Отметь хотя бы один приоритет у записи.')
    top = [f'«{names[v]}» — {n}' for v, n in counts.most_common()]
    highest = max(counts.values())
    leaders = [f'«{names[v]}»' for v, n in counts.items() if n == highest]
    if highest == 1:
        lead = 'В этот момент на первом месте ' + leaders[0] + '.' if len(counts) == 1 else 'В каждой ситуации у тебя свой ответ. Пока ни один не повторился.'
    else:
        lead = 'Чаще всего в твоих ответах встречается ' + ', '.join(leaders[:3]) + '.'
    sections = ['## Что было важнее всего', lead, '\n'.join('- ' + x for x in top)]
    compared = []
    for group in by_topic.values():
        for other in group[1:]:
            if group[0][1] != other[1]:
                compared.append(f"**{group[0][0]}**\n\n- {other[2]}\n- {group[0][2]}")
                break
    if compared:
        sections += ['## Одна ситуация, разные приоритеты', *compared,
                     'Что изменилось между этими моментами? Чему хочется уделить внимание в следующий раз?']
    else:
        sections += ['## Что сравнить', 'Пока нет разных ответов в одной теме. Вспомни похожую ситуацию и отметь, что было важнее тогда.']
    sections += ['## Моменты из дневника', '\n'.join('- ' + m for m in moments)]
    return '\n\n'.join(sections)


@router.post('/api/values')
async def generate(req: ValuesRequest, user: dict = Depends(validate_twa_data),
                   db: AsyncSession = Depends(get_session)):
    return await save_report(req, user, db, legacy='comparisons' not in req.model_fields_set)


async def save_report(req, user, db, *, legacy=False):
    if req.report_type != 'values':
        raise HTTPException(400, 'Неизвестный тип отчёта.')
    start, end = _period_bounds(req.period, req.start_date, req.end_date, req.today)
    rows = await period_rows(db, user['id'], start, end)
    content = build_report(rows) if legacy else comparison_report(rows, req.comparisons)
    report = BehavioralReport(user_id=user['id'], title='Мои ценности', period_start=start,
                              period_end=end, content=content)
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return {k: getattr(report, k) for k in ('id', 'title', 'period_start', 'period_end', 'created_at', 'content', 'is_read')}
