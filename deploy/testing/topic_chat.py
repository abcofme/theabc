"""Начало разговора по выбранной теме. Маршрут подключён только на полигоне."""
import re
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import Table

from backend.api.routers import chat_history, diary_modes
from backend.api.security import require_same_origin, validate_twa_data

router = APIRouter()

OPENINGS = {
    "stress": "Расскажешь, что тебя так напрягает?",
    "sleep": "Что мешает тебе сейчас уснуть?",
    "energy": "Тяжёлый день? Или это уже давно тянется?",
    "thoughts": "Какая мысль всё время возвращается?",
}

GUIDANCE = """Отвечай на последнюю реплику. Начальная тема — только повод начать беседу.
Когда человек сменил тему, оставь предыдущую, даже если там остался открытый вопрос.
Прямой вопрос важнее желания утешить. Ответь по существу и остановись, если мысль завершена.
При действительно важном пробеле можно задать один короткий вопрос. Не заканчивай каждый ответ вопросом.
Не отправляй проходить тесты, в другой раздел или в игру. Никаких шкал и обязательных шагов.
Учитывай tests и related только при явной связи. Прошлая запись не является сегодняшним событием.
Личный выбор работы, отношения, характер и мотивация входят в сферу психологической поддержки.
В reply короткое сообщение для телефона. Не додумывай частоту событий, количество оставшихся
дней, чужие ожидания и договорённости. Не начинай со слов «Понимаю, как…» и не пересказывай
условия режима. Последняя явная просьба человека важнее выбранного ранее стиля беседы.
"""

# Идентификаторы совпадают с каталогом. Модель не создаёт названий, ссылок или результатов.
SUBJECTS = {
    2: "начало общения", 3: "первое впечатление", 4: "выбор профессии",
    5: "реакция на стресс", 6: "усталость и восстановление", 8: "самооценка и ожидания",
    9: "удовлетворённость жизнью", 10: "дружба и личные границы", 11: "умение слушать",
    12: "моя роль в команде", 13: "поведение в конфликте", 14: "перепады настроения",
    15: "волнение и общение", 16: "любимые занятия", 17: "ценности в карьере",
    18: "мотивация к работе", 19: "принятие решений", 20: "эмпатия",
    21: "помощь другим в ущерб себе", 27: "темп и переключение",
}
TESTS = """
Поля source и offer — номера или null. Обычно оба null. В reply не говори о подборе.
Если в memory.tests есть результат, который прямо помогает понять именно эту ситуацию,
включи одно конкретное наблюдение из него в тёплый ответ. Свяжи его со словами человека
как предположение, без ярлыков и вывода о причинах. Укажи в source номер id использованного
результата. Если ответ основан лишь на словах человека, source оставь null.
Сначала проверяй готовые результаты. Стресс и способы справляться с ним относятся к 5.
14 относится к перепадам настроения, не приписывай их из-за одного упоминания стресса.
Для бессонницы отдельного теста нет. Не подбирай по одному названию кнопки.
Когда используешь source, переведи наблюдение в конкретную мысль или действие
в этой ситуации, которое человек может узнать или поправить. Обойдись без вводных
про результаты, терминов из описания типа личности и пересказа интерпретации.
Для простого отклика достаточно одной-двух фраз. Не упоминай номера, интерфейс,
приложение или действия кнопок. Не обещай, что тест что-то покажет или объяснит.
"""
DECLINE = re.compile(r"без (?:всяких )?тест|не (?:хочу|нуж\w*|предлагай|надо)[^.!?]{0,32}тест|"
                     r"просто (?:выслушай|послушай|выговориться)", re.I)
ASK = re.compile(r"(?:подбер|подобра|посовету|хочу|пройти|како\w*|нужен)[^.!?]{0,36}тест|"
                 r"тест (?:на|по|про)\b", re.I)
STYLES = {
    "situation": """Человек хочет обсудить событие. Помоги рассмотреть, что произошло, что его задело
и на что он может повлиять. Начни с самой важной для него детали, без анкеты и непрошеных советов.""",
    "self": """Человек хочет разобраться в себе. Объясни возможную связь между его реакцией
и тем, что ему важно. Покажи, как проверить эту догадку на его собственном примере.""",
    "tests": """Человек интересуется своими результатами. Если речь идёт уже о другом,
переключись и не привязывай новую тему к тестам без необходимости.""",
    "support": """Сначала откликнись на то, что задело человека. Не спеши решать его проблему.
Если уместно, задай один простой вопрос о конкретной детали. Не превращай разговор в интервью.""",
    "listen": """Человек выбрал «Просто выговориться». Откликнись на то, что его задело, одной
или двумя тёплыми фразами до 30 слов. Без вопросов, советов, разбора, заданий и приглашений
продолжить. Например, на «весь день помогаю, и ни одного спасибо» — «Эх, столько сил отдаёшь,
а хочется, чтобы это хоть кто-то заметил». Не переноси факты примера в ответ.""",
    "solve": """Человек нажал «Найти решение». Посмотри, что именно беспокоит его в этой беседе.
Ответь максимум в двух коротких предложениях до 40 слов. Предложи ровно один посильный шаг
по этой трудности. Например, при страхе подвести близкого можно предложить одну фразу,
с которой начать честный разговор. Без вводной, плана, списков и вопроса вдогонку. Не назначай
сроки, не придумывай обещания за человека. Если пока непонятно, что случилось, вместо совета
задай один уточняющий вопрос. Оставайся в рамках психологической поддержки.""",
}


class Discussion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    test_id: int = Field(strict=True, gt=0)
    progress_id: int = Field(strict=True, gt=0)
    opening: StrictBool
    suggested: StrictBool = False


class TopicMessage(diary_modes.Conversation):
    mode: Literal["chat"]
    topic: Literal["stress", "sleep", "energy", "thoughts", "diary"]
    style: Literal["support", "listen", "solve", "situation", "self", "tests"]
    message_id: UUID
    defer_entry: Literal[True]
    allow_offer: StrictBool = False
    discuss_test_id: Annotated[int, Field(strict=True, gt=0)] | None = None
    hint_test_id: Annotated[int, Field(strict=True, gt=0)] | None = None
    discussion: Discussion | None = None
    entry_turn_ids: list[Annotated[int, Field(strict=True, ge=1, le=2**53 - 1)]] = Field(max_length=32)


def keywords(text):
    # Две общие основы отсеивают одиночные совпадения вроде «работа» или «устал».
    words = re.findall(r"[а-яa-z]{5,}", text.casefold().replace("ё", "е"))
    return {word[:5] for word in words} - {
        "сегод", "вчера", "очень", "сейча", "опять", "кажет", "когда", "прост", "вообщ",
        "снова", "потом", "этого", "ничег", "чтобы", "хочет", "после", "тольк", "перед",
    }


DISCUSSION = """
Это разговор о результате теста. В memory.tests первым идёт выбранный результат.
Ответь на вопрос по существу в двух-трёх коротких фразах, без вступления и ярлыков.
Дай понятное объяснение или пример того, что можно попробовать, опираясь на деталь результата.
Для ответа можно привлечь другой результат и одну запись из related только при прямой связи.
Отличай слова человека от интерпретации. Запись относится к прошлому, пример не является
фактом биографии. Не объясняй причины поведения одним тестом и не ставь диагноз.
Если без деталей не обойтись, после ответа можно задать один простой уточняющий вопрос.
Не проси описать всё заново. Короткий ответ человека дополняет уже сказанное.
Не назначай другой тест. В offer всегда null. В source укажи id основного результата,
если использовал его. Не называй номера и не обсуждай интерфейс.
"""

# Для коротких вопросов ищем также слова по теме теста. Простого совпадения
# вроде «работа» недостаточно для переноса истории в текущий разговор.
RELATED = {
    2: "знакомиться заговорить общение", 3: "впечатление жесты голос",
    4: "профессия работа интерес", 5: "стресс напряжение дедлайн сроки откладываю",
    6: "усталость отдых силы", 8: "самооценка сравниваю требую",
    9: "счастье мечта жизнь", 10: "дружба границы поддержка", 11: "слушать перебиваю разговор",
    12: "команда организация коллеги", 13: "ссора конфликт споры уступать",
    14: "настроение переживания задевает", 15: "волнение встреча тревога",
    16: "занятие задачи интересно", 17: "карьера стабильность повышение",
    18: "мотивация работа интерес", 19: "выбор решение сомнения",
    20: "переживания чужие сочувствие", 21: "помощь просьба отказать", 27: "темп переключение общение",
}


PROFILE = """
Объясняй результаты по-человечески. Сначала дай конкретный ответ на сам вопрос.
При сравнении найди две-три уместные детали из разных пройденных тестов и объясни,
как они сочетаются. Если есть расхождение, покажи, в каких разных ситуациях могут
проявляться обе стороны. Связывай со словами человека или подходящим эпизодом из related.
Если он просит вспомнить записи, используй entries. Не придумывай событий или результатов.
Если есть только один результат, работай с ним. Если нет ни одного, опирайся на рассказ.
Отметь отсутствие результатов лишь при прямом вопросе о них. Не выдавай результаты
за диагноз, ярлык или оценку пригодности.
Если спрашивает о выборе работы и известны интересы, предпочтения или подходящие результаты,
предложи пару конкретных направлений или ролей для пробы. Объясни связь и как её проверить.
Если опоры нет, сначала спроси, какое занятие увлекает. Не приписывай способности, профессию
или мотивы по одному случаю из жизни. Не уходи к прежней проблеме или общему предостережению.
Если тема изменилась, ответь на новый вопрос. Не обсуждай тесты по инерции.
Обычно достаточно 2–4 коротких предложений. Без обязательного встречного вопроса.
В source верни id использованного теста или массив из двух-трёх разных id из memory.tests,
если опирался на несколько. Без опоры на тесты — null. В offer всегда null. Номера в reply не пиши.
"""
NO_RESULTS = """
Сохранённых результатов нет. Если спросили, что говорят тесты, прямо скажи, что пока не видишь
результатов. Не подменяй их догадками по предыдущей теме беседы. В таком случае не называй
профессий и черт характера, задай один вопрос по новой теме. В source и offer всегда null.
"""
CAREER = re.compile(
    r"профориентац|выбор.{0,12}професси|кем (?:мне )?(?:стать|работать)|"
    r"(?:как(?:ая|ие|ую|ой|ом|ое)|что за|подойд[её]т|подходит|выбрать|сменить).{0,30}(?:работ[уаеы]|професси|сфер[ауе]|карьер)|"
    r"(?:работ[ауеы]|професси\w*|сфер[ауе]|карьер\w*).{0,25}(?:подойд[её]т|подходит|выбрать|мо[еёя] ли)", re.I,
)
RESULT_REQUEST = re.compile(
    r"результат\w*.{0,30}(?:тест|сочета|противореч|сравни|говор|знач|работ|отношен)|"
    r"(?:мо[иём]\w*|пройден\w*|эт[ио]\w*|по|сравни\w*|сопостав\w*|обсуди\w*)\s+(?:мо\w+ )?(?:тест|результат)|"
    r"(?:что|как).{0,20}(?:говорят|показа\w*|значит).{0,25}тест|тест\w*.{0,28}(?:показал|говорят|прош[её]л|пройден)",
    re.I,
)
RELATION = re.compile(r"отношени|дружб|близост|партн[её]р|общени|конфликт|ссор", re.I)
FIND_TEST = re.compile(
    r"(?:подбер\w*|подобрать|посоветуй|пройти|нужен|какой)\s+(?:мне |ещ[её] |один |новый |нужен )*тест\b", re.I,
)


def profile_request(req, words):
    if req.discuss_test_id or DECLINE.search(words):
        return False
    if req.discussion and req.discussion.opening:
        return False
    if FIND_TEST.search(words):
        return False
    return bool(RESULT_REQUEST.search(words) or CAREER.search(words) or req.style in ("tests", "self"))


def sources(tests):
    # Модель может сослаться только на материалы этого пользователя из текущего запроса.
    by_id = {row["id"]: row.get("progress_id") for row in tests if row.get("id") in SUBJECTS}

    def select(source, offer):
        values = source if isinstance(source, list) else [source]
        ids = list(dict.fromkeys(i for i in values if type(i) is int and i in by_id))[:3]
        if not ids:
            return None
        link = {"kind": "source", "id": ids[0]}
        if len(ids) > 1:
            link["results"] = [{"id": i, "progress_id": by_id[i]} for i in ids]
        return link

    return select


def discussion_context(req, personal, profile):
    context = req.discussion
    tests = personal["tests"]
    result = next((row for row in tests if row["id"] == context.test_id), None)
    if not result or result.get("progress_id") != context.progress_id:
        raise HTTPException(409, "Результат изменился. Открой его заново в тестах.")
    if profile:
        return PROFILE, sources(tests)
    tests.remove(result)
    tests.insert(0, result)
    instructions = DISCUSSION
    if not context.suggested:
        instructions += "\n" + PROFILE
    if context.suggested:
        instructions += "\nЧеловек выбрал готовый вопрос. Его формулировка не подтверждает, что это уже случилось."
    if context.opening:
        instructions += "\nСейчас нужен ответ на выбранный вопрос. Начни сразу с того, что подсказывает этот результат."
    else:
        instructions += "\nПродолжай беседу. Если тема изменилась, следуй за человеком, не навязывай выводы теста."

    return instructions, sources(tests)


def test_context(req, data, personal, profile):
    words = data["words"]
    if DECLINE.search(words):
        return "Не упоминай тесты и не делай выводов по ним.", None
    if req.discussion:
        return discussion_context(req, personal, profile)
    if profile:
        if not personal["tests"]:
            return PROFILE + NO_RESULTS, sources([])
        return PROFILE, sources(personal["tests"])
    results = {row["id"]: row for row in personal["tests"] if row.get("id") in SUBJECTS}
    target = req.discuss_test_id
    if target is not None and target not in results:
        raise HTTPException(422, "Не нашёл этот результат в твоём профиле. Можно продолжить разговор.")
    if req.style == "listen":
        return "Не упоминай тесты и не делай выводов по ним.", None
    hints = TESTS
    if target and req.style == "tests" and not data["history"]:
        personal["tests"] = [results[target]]
        return (f"Пользователь только что прошёл тест {target}. Коротко и бережно объясни смысл результата "
                "на бытовом примере. Не выдумывай обстоятельств и не присваивай человеку тип. "
                "В offer всегда null.", lambda source, offer: {"kind": "source", "id": target})
    if target:
        personal["tests"] = [results[target]]
        hints += f"""
Только что пройден тест {target}. Вернись к ситуации из беседы перед тестом.
В двух коротких фразах свяжи одну деталь результата с этой ситуацией и уточни,
откликается ли это человеку. В source укажи {target}. Не начинай разговор заново.
"""
    elif req.hint_test_id in SUBJECTS:
        hints += f"\nВозможная тема текущего запроса — {req.hint_test_id} ({SUBJECTS[req.hint_test_id]}). Проверь по смыслу."
    # Не прерываем самый первый рассказ, не повторяем карточку и не подменяем отказ.
    asked = ASK.search(words)
    permitted = (req.allow_offer and not target and (data["history"] or asked)
                 and req.hint_test_id not in results)
    available = {key: title for key, title in SUBJECTS.items() if permitted and key not in results
                 and (req.hint_test_id != 5 or key != 14)}
    if available:
        hints += f"""
Только если готового результата нет и запрос на самопонимание уже ясен, в offer можно
указать номер одного полезного теста из списка {available}. Выбирай по сути запроса.
Не предлагай при смене темы, просьбе о поддержке, отказе, кризисе, неясной ситуации.
Не делай выводов по непройденному тесту. Предложение теста целиком помещается в offer.
При offer в reply оставь только одну человеческую фразу о ситуации, без вопроса вдогонку.
Не называй и не описывай тест даже по прямой просьбе подобрать его.
"""
    else:
        hints += "\nВ offer всегда null."

    def select(source, offer):
        if target:
            return {"kind": "source", "id": target}
        if type(source) is int and source in results:
            return {"kind": "source", "id": source}
        if source is None and asked and req.hint_test_id in available:
            return {"kind": "offer", "id": req.hint_test_id}
        if source is None and type(offer) is int and offer in available:
            return {"kind": "offer", "id": offer}
        return None

    return hints, select


def topic_context(req, data, personal, recall):
    opening = ""
    words = data["words"]
    profile = profile_request(req, words)
    if req.topic in OPENINGS:
        data.pop("question", None)
    if req.topic in OPENINGS and not profile and not data["history"]:
        opening = f"Ты уже начал разговор вопросом «{OPENINGS[req.topic]}». Не повторяй его. "
    focus = []
    if profile:
        if CAREER.search(words):
            focus.extend([4, 17, 16, 18, 12])
        if RELATION.search(words):
            focus.extend([10, 13, 11, 20, 2])
        if req.hint_test_id in SUBJECTS:
            focus.append(req.hint_test_id)
        tests = personal["tests"]
        tests.sort(key=lambda t: focus.index(t["id"]) if t.get("id") in focus else len(focus))
    if not recall:
        # Используем слова автора, не предположения собеседника и не название кнопки.
        entries = personal.pop("entries", [])
        current = data["words"]
        if current == "Найти решение" and data["history"]:
            current = data["history"][-1]["words"]
        terms = keywords(current)
        if profile:
            terms |= keywords(" ".join(RELATED[i] for i in focus))
        elif req.discussion:
            terms |= keywords(RELATED.get(req.discussion.test_id, ""))
            if not req.discussion.opening:
                terms |= keywords(" ".join(row["words"] for row in data["history"][-2:]))
        related = sorted(
            ((len(terms & keywords(row["text"])), row) for row in entries),
            key=lambda item: item[0], reverse=True,
        )
        personal["related"] = [row for hits, row in related[:2] if hits >= 2]
    hints, select = test_context(req, data, personal, profile)
    for index, row in enumerate(personal["tests"]):
        reading = row.pop("reading", None)
        row.pop("progress_id", None)
        if reading and ((profile and index < 5) or req.discuss_test_id == row["id"]
                        or (req.discussion and row["id"] == req.discussion.test_id)):
            row["text"] = reading
    style = "" if req.discussion or (profile and req.style not in ("self", "tests")) else STYLES[req.style]
    if req.style == "tests" and not profile and not req.discuss_test_id and not req.discussion:
        style = STYLES["support"]
    return {"instructions": opening + GUIDANCE + style + "\n" + hints, "select_test": select}


@router.post("/api/diary/conversation/topic", dependencies=[Depends(require_same_origin)])
async def topic_message(req: TopicMessage, response: Response, user: dict = Depends(validate_twa_data),
                        turns: Table = Depends(chat_history.get_turns)):
    return await diary_modes.respond(req, response, user, turns, customize=topic_context)
