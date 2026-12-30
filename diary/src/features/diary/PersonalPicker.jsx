import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { rememberMatch } from '../path/journey';
import ProfileTile from '../profile/ProfileTile';
import ProfileArt from '../profile/ProfileArt';
import RecommendedTest from '../tests/RecommendedTest';
import { DiaryTopicArt } from '../tests/DiaryTopicBanner';
import { subjects, themes } from './picker';
import { clarify, fitRequest, recentSignals } from './testFit';
import { illustrations } from './topicArt';
import './personal-picker.css';

const topicNames = ['О себе', 'Об отношениях', 'О стрессе и усталости', 'О работе'];

export default function PersonalPicker({ diary, onClose, onBack = onClose, initialTopic = null }) {
  const { profile } = useProfile();
  const { navigate } = useAppNav();
  const catalog = profile.categories.flatMap(c => c.tests).filter(t => subjects[t.id]);
  const recent = recentSignals(diary?.entries);
  const [text, edit] = useState('');
  const [query, setQuery] = useState(null);
  const [topic, pick] = useState(initialTopic);
  const [history, setHistory] = useState([]);
  const [selected, select] = useState(null);
  const [others, showOthers] = useState(false);
  const top = useRef(null);
  const theme = themes[topic];
  const match = theme ? clarify(topic, history, catalog, recent)
    : query !== null ? fitRequest(query, catalog, recent) : {};
  const { question, options } = match;
  const best = catalog.find(test => test.id === selected) || match.test;
  const choices = others ? catalog.filter(t => t.id !== match.test?.id)
    .sort((a, b) => Number(a.passed) - Number(b.passed) || (recent.get(b.id) || 0) - (recent.get(a.id) || 0))
    : match.choices;
  const fromDiary = query === '' && !theme;
  const title = best ? 'Подходящий тест' : others ? 'Другие тесты' : topicNames[topic] || 'Подобрать тест';
  const reset = () => {
    pick(null);
    setQuery(null);
    setHistory([]);
    select(null);
    showOthers(false);
  };
  const back = () => {
    if (selected) select(null);
    else if (others) showOthers(false);
    else if (history.length) setHistory(history.slice(0, -1));
    else if (theme && topic !== initialTopic) pick(null);
    else if (query !== null) setQuery(null);
    else onBack();
  };
  const open = () => {
    const group = themes.find(t => t.ids.includes(best.id));
    rememberMatch(group.name, best.id, subjects[best.id][1]);
    onClose();
    navigate({ tab: 'tests', testId: best.id, resume: true });
  };
  useLayoutEffect(() => {
    top.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0 });
  }, [history, topic, selected, others, query]);

  return <Page title={title} onBack={back}>
    <div className="journey-picker personal-picker" ref={top}>
      {best ? <>
        <section className="ui-card journey-match">
          <div className="journey-say">
            <DiaryTopicArt testId={best.id} />
            <div>
              <p className="ui-secondary">{best.passed ? 'Уже есть результат' : '20 вопросов · около 3 минут'}</p>
              <ClayText as="h3" text={subjects[best.id][0]} />
            </div>
          </div>
          <p className="font-bold">{subjects[best.id][1]}?</p>
          {fromDiary && !others && <p>Эта тема встречается в твоих недавних записях.</p>}
          <p className="ui-secondary">{best.name}</p>
        </section>
        <RecommendedTest test={best} open={open} />
        {catalog.length > 1 && <button type="button" className="ui-button ui-button--secondary"
          onClick={() => { select(null); showOthers(true); }}>Выбрать другой тест</button>}
        <button type="button" className="ui-button ui-button--quiet" onClick={reset}>Другой запрос</button>
      </> : choices ? <>
        {!others && <p className="font-bold text-lg">{choices.length ? 'Что хочется понять точнее?' : 'В этой теме пока нет тестов.'}</p>}
        {choices.map(({ id, passed }) => <button key={id} type="button" className="journey-row clay-raised-sm" onClick={() => select(id)}>
          <DiaryTopicArt testId={id} />
          <span><strong>{subjects[id][0]}</strong><small>{subjects[id][1]}?{passed && ' · Есть результат'}</small></span>
          <ChevronRight size={18} />
        </button>)}
        <button type="button" className="ui-button ui-button--quiet" onClick={reset}>Другой запрос</button>
      </> : question ? <>
        <div className="ui-card journey-question" key={question.title} aria-live="polite">
          <ProfileArt name={illustrations[topic]} className="journey-figure" />
          <h3 className="text-[22px] leading-[1.3] font-bold text-balance">{question.title}</h3>
        </div>
        {options.map(({ label, index }) => <button type="button" key={label} className="ui-button ui-button--secondary"
          onClick={() => setHistory([...history, { question, index }])}>{label}</button>)}
        <button type="button" className="ui-button ui-button--quiet"
          onClick={() => setHistory([...history, { question, index: -1 }])}>Пока не знаю</button>
      </> : <>
        {query === null ? <form className="ui-card journey-match" onSubmit={event => {
          event.preventDefault();
          if (text.trim()) setQuery(text.trim());
        }}>
          <label className="font-bold text-lg" htmlFor="test-request">Что хочется понять?</label>
          <textarea id="test-request" className="ui-input" rows={2} maxLength={700} value={text}
            onChange={event => edit(event.target.value)} placeholder="Например, как я реагирую на стресс" />
          {text.trim() ? <button className="ui-button ui-button--primary" type="submit">Подобрать тест</button>
            : recent.size > 0 && <button className="ui-button ui-button--secondary" type="button"
              onClick={() => setQuery('')}>Подобрать по записям</button>}
        </form> : <p role="status">Помоги уточнить, какая тема ближе.</p>}
        {query === null && <p className="font-bold px-1">Или выбери тему</p>}
        {themes.map((item, i) => <ProfileTile key={item.name} title={topicNames[i]} art={illustrations[i]}
          caption={illustrations[i].caption} onClick={() => pick(i)} />)}
        {query !== null && <button type="button" className="ui-button ui-button--quiet" onClick={reset}>Изменить запрос</button>}
      </>}
    </div>
  </Page>;
}
