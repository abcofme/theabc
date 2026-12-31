import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { useTheme } from '../../context/theme';
import { useAppNav } from '../../navigation/appNav';
import { useBackHandler } from '../../navigation/backStack';
import { rememberMatch } from '../path/journey';
import { DiaryTopicArt } from '../tests/DiaryTopicBanner';
import { Question } from './DialogTurns';
import { subjects, themes } from './picker';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { quickTopics, saveTopicNote, topicTest } from './quickTopics';
import { illustrations } from './topicArt';
import pencil from '../../assets/icons/pen-line.webp';
import tests from '../../assets/tests/diary-answers.webp';
import '../quest/quest.css';
import './topic-choice.css';

export default function TopicChoice({ active, initialTopic = null, onClose, onBack = onClose, children }) {
  const { profile } = useProfile();
  const { today } = useTheme();
  const { navigate } = useAppNav();
  const [index, select] = useState(initialTopic);
  const [option, choose] = useState(null);
  const panel = useRef(null);
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const group = quickTopics[index];
  const test = option && profile.categories.flatMap(c => c.tests).find(t => t.id === option.testId);
  const back = () => {
    if (saving.current) return;
    setError('');
    if (option) choose(null);
    else if (group && index !== initialTopic) select(null);
    else onBack?.();
  };
  useBackHandler(!onClose && active && !!group, back, { keepLayout: true });

  useLayoutEffect(() => {
    if (!group || (!active && !onClose)) return;
    const node = panel.current;
    const pane = node.closest('.overflow-y-auto, .app-main');
    if (!pane) return;
    const top = node.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    const bottom = top + node.offsetHeight - pane.clientHeight;
    if (top < 0 || bottom > 0) pane.scrollTop += Math.min(top - 16, bottom + 16);
  }, [index, group, option, active, onClose]);

  const open = target => {
    onClose?.();
    navigate(target);
  };
  const openTest = () => {
    rememberMatch(themes[index].name, test.id, subjects[test.id][1]);
    open(topicTest(option));
  };
  const save = async () => {
    if (saving.current) return;
    const owner = currentUser()?.id;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const entry = await saveTopicNote(api, today, option, option.runId);
      if (currentUser()?.id !== owner) return;
      window.dispatchEvent(new CustomEvent('diary:changed', { detail: { entry } }));
      if (panel.current?.getClientRects().length) {
        open({ tab: 'diary', date: today, topicEntryId: entry.id });
      } else {
        window.dispatchEvent(new Event('diary:recorded'));
      }
    } catch (e) {
      setError(e.status && e.status < 500 ? e.message : 'Не удалось подтвердить сохранение. Попробуй ещё раз.');
    } finally {
      saving.current = false;
      setPending(false);
    }
  };
  const panelBody = <div ref={panel} className="q-scene q-start topic-choice">
    {!group ? <>
      <Question active prompt="Выбери тему">
        <small>Потом выбери ситуацию. Я предложу тест или запись.</small>
      </Question>
      <div className="q-grid">
        {quickTopics.map(({ title }, i) => <button type="button" className="q-tile" key={title} onClick={() => select(i)}>
          <img src={illustrations[i].image} alt="" />{title}
        </button>)}
      </div>
      {children}
    </> : <>
      <div className="topic-head">
        <button type="button" className="topic-back" aria-label="Назад" disabled={pending} onClick={back}><ArrowLeft size={22} /></button>
        <img src={illustrations[index].image} alt="" />
        <strong>{group.title}</strong>
      </div>
      {!option ? <>
        <h3 className="q-title" aria-live="polite">Что тебе ближе?</h3>
        <div className="topic-options-list">
          {group.options.map(item => <button key={item.testId} type="button" className="q-option"
            onClick={() => choose({ ...item, runId: crypto.randomUUID() })}>
            <DiaryTopicArt testId={item.testId} />
            <span>{item.label}</span>
            <ChevronRight size={19} />
          </button>)}
        </div>
      </> : <>
        <Question active prompt="Как продолжим?" />
        <p className="topic-text">{option.text}</p>
        <button type="button" className="q-main topic-action" disabled={!test || pending} onClick={openTest}>
          <img src={tests} alt="" />
          <span>{!test ? 'Тест недоступен' : test.passed ? 'Посмотреть результат' : 'Подобрать тест'}
            <small>{subjects[option.testId][0]}</small></span><ChevronRight size={21} />
        </button>
        <button type="button" className="q-option topic-action" disabled={pending} onClick={save}>
          <img src={pencil} alt="" />
          <span>{pending ? 'Сохраняю…' : 'Сделать запись'}<small>Сразу в дневник</small></span><ChevronRight size={21} />
        </button>
        {error && <p role="alert">{error}</p>}
      </>}
    </>}
  </div>;
  if (!onClose) return panelBody;
  return <Page title="Подобрать тест" onBack={back}>
    <div className="ui-card quest topic-sheet">{panelBody}</div>
  </Page>;
}
