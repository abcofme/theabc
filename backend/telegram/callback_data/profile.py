from enum import Enum
from hashlib import blake2s

from aiogram.filters.callback_data import CallbackData


class Profile(CallbackData, prefix="profile"):
    pass


class Psychologist(CallbackData, prefix="psychologist"):
    pass


class MainMenu(CallbackData, prefix="main_menu"):
    pass


class TechSupport(CallbackData, prefix="tech_support"):
    pass


class ContactTopic(str, Enum):
    SUPPORT = "Техподдержка"
    PARTNERSHIP = "Партнёрство"


class ContactTopicChoice(CallbackData, prefix="contact_topic"):
    topic: str

    @classmethod
    def for_label(cls, label: str) -> "ContactTopicChoice":
        return cls(topic=blake2s(label.encode(), digest_size=8).hexdigest())


class AboutDiary(CallbackData, prefix="about_diary"):
    pass

class AboutTests(CallbackData, prefix="about_tests"):
    pass


class AboutProject(CallbackData, prefix="about_project"):
    pass


# У новых кнопок другой экран возврата. Старые сообщения по-прежнему ведут в меню.
class TestsVideo(CallbackData, prefix="tests_video"):
    pass


class TestsSupport(CallbackData, prefix="tests_support"):
    pass


class TestCategoryDesc(CallbackData, prefix="test_cat_desc"):
    name: str
