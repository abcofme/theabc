import { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarDays, Plus, MessageCircle, ChevronRight } from '../../components/ClayIcon';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { isTestSite } from '../../utils/platform';
import useDiary from './useDiary';
import { WinterBrand, WinterQuestion } from '../winter/WinterDecor';
import WeekStrip from './WeekStrip';
import EntryList, { AnalysisHint } from './EntryList';
import EntryForm from './EntryForm';
import { entryDraftKey } from './drafts';
import MonthSheet from './MonthSheet';
import DaySheet from './DaySheet';
import ScreenState from '../../components/ScreenState';
import ClayText from '../../components/ClayText';
import AnalysisPath from './AnalysisPath';
import DiaryStreak from './DiaryStreak';
import { dayKey, analysisLock, newestEntryFirst } from './utils';
import ProgressBanner from '../../components/ProgressBanner';
import diaryBook from '../../assets/tests/diary-answers.webp';
import { lazyScreen } from '../../components/lazyScreen';
import './diary-today.css';
import './journey.css';

const TestPicker = lazyScreen(() => import('./TestPicker'));
const JournalHeader = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./JournalHeader')) : null;
const JournalDay = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./WeekProgress')) : null;

// Дневник открывается на сегодняшнем дне: что произошло сегодня, ответ дневника и неделя вокруг.
export default function DiaryTab({ active, covered, today, winter, isMonthOpen, setIsMonthOpen, request }) {
  const { profile } = useProfile();
  const { navigate } = useAppNav();
  const [reloadTick, setReloadTick] = useState(0);
  const diary = useDiary(today);
  const { entries, streak, overviewStatus, loadOverview, loadMonth } = diary;

  const [openDay, setOpenDay] = useState(null);
  const [linkedEntryId, setLinkedEntryId] = useState(null);
  const [isComposerOpen, setIsComposerOpen] = useState(isTestSite ? 'initial' : false);
  const [dismissedRequest, setDismissedRequest] = useState(null);
  const [picking, setPicking] = useState(false);
  const activeRequest = request?.date === today && request.id !== dismissedRequest ? request : null;
  const compose = isTestSite && activeRequest?.compose;
  // TestPicker выбирает первый экран при монтировании, когда уже известен незакрытый шаг.
  const checkStep = isTestSite && activeRequest?.checkStep && overviewStatus === 'ready';
  const focus = activeRequest?.focus;
  const question = focus?.question || activeRequest?.question;
  const card = isTestSite && activeRequest?.card;
  const draftKey = card && !focus ? `card:${today}:${card}` : entryDraftKey(today, focus);
  const [savedEntryId, setSavedEntryId] = useState(null);

  const lock = analysisLock(profile);

  // Вернулись в приложение — мог смениться день, а записи — добавиться с другого устройства
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      setReloadTick(t => t + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, reloadTick]);

  const entriesByDay = useMemo(() => {
    const map = new Map();
    entries.forEach(e => map.set(e.date, [...(map.get(e.date) || []), e]));
    map.forEach(list => list.sort(newestEntryFirst));
    return map;
  }, [entries]);
  const daysWithEntries = useMemo(() => new Set(entriesByDay.keys()), [entriesByDay]);

  const todayEntries = entriesByDay.get(today) || [];
  const showComposer = todayEntries.length === 0 || !!question || compose ||
    (isComposerOpen === 'initial' ? !todayEntries.some(e => diary.isPending(e.id)) : isComposerOpen);
  const recentDays = Array.from({ length: 6 }, (_, i) => dayKey(subDays(parseISO(today), i + 1)))
    .filter(key => entriesByDay.has(key))
    .slice(0, 3);

  const selectDay = (key) => {
    setLinkedEntryId(null);
    if (key === today) {
      setOpenDay(null);
      setIsMonthOpen(false);
    } else {
      setOpenDay(key);
    }
  };

  const showEntry = entry => {
    if (entry.date !== today) {
      setLinkedEntryId(entry.id);
      setOpenDay(entry.date);
      return;
    }
    requestAnimationFrame(() => document.getElementById(`diary-entry-${entry.id}`)?.scrollIntoView({ block: 'start' }));
  };

  // Подсказка ведёт на другую вкладку — закрываем открытые поверх дневника экраны
  const closeSheets = () => {
    setOpenDay(null);
    setIsMonthOpen(false);
  };

  const closeComposer = (saved = false) => {
    if (question || compose) setDismissedRequest(request.id);
    if (saved || !focus) setIsComposerOpen(false);
  };

  const addToday = async (text, options) => {
    const id = await diary.addEntry(today, text, options);
    setSavedEntryId(id);
    closeComposer(true);
  };

  const placeholder = overviewStatus === 'loading' ? (
    <ScreenState loading title="Загружаем записи…" />
  ) : overviewStatus === 'error' ? (
    <ScreenState error title="Не удалось загрузить дневник" onRetry={() => setReloadTick(t => t + 1)} />
  ) : null;

  const composer = <>
    {!showComposer && (
      <button type="button" onClick={() => setIsComposerOpen(true)} className="ui-button ui-button--primary">
        <Plus size={20} /> {isTestSite ? 'Новый диалог' : 'Записать событие'}
      </button>
    )}
    {showComposer && (
      <div className={isTestSite ? 'ui-card dialog-box' : 'ui-card winter-composer'}>
        <EntryForm
          key={focus || card || activeRequest?.freshDraft ? request.id : today}
          cardQuestion={card ? question : undefined}
          askBeforeAnalysis={isTestSite}
          scrollRequestId={compose ? request.id : undefined}
          scrollToDialog={isComposerOpen === true}
          quick={!!focus || (!question && !todayEntries.length)}
          rows={winter ? 4 : 6}
          draftKey={draftKey}
          question={question}
          focus={focus}
          onOtherQuestion={focus ? () => navigate({ tab: 'tests', testId: focus.test_id }) : undefined}
          onSubmit={addToday}
          onCancel={question || (todayEntries.length > 0 && isComposerOpen !== 'initial') ? () => closeComposer() : undefined}
        />
        {isTestSite && <AnalysisHint lock={lock} />}
      </div>
    )}
  </>;

  return (
    <>
      <div className="app-screen diary-today flex flex-col flex-1" data-journal={isTestSite || undefined} style={winter && isMonthOpen ? { display: 'none' } : undefined}>
        {JournalHeader ? <Suspense fallback={<div className="h-16" />}>
          <JournalHeader today={today} winter={winter} onCalendar={() => setIsMonthOpen(true)} />
        </Suspense> : <header className="progress-header diary-header">
          <div>
            {winter && <WinterBrand />}
            <h1 className="screen-title"><ClayText text="Сегодня" /></h1>
            <button type="button" onClick={() => setIsMonthOpen(true)} aria-label="Открыть календарь"
              className="winter-date mt-2">
              <CalendarDays size={20} />{format(parseISO(today), 'd MMMM', { locale: ru })}<ChevronRight size={14} />
            </button>
          </div>
          <ProgressBanner title={!isTestSite && diary.pendingStep ? 'Как прошёл шаг?' : 'О чём думаешь?'}
            onClick={() => setPicking('tests')}>
            <img src={diaryBook} alt="" draggable="false" className="progress-banner__art" />
          </ProgressBanner>
        </header>}

        <WeekStrip today={today} daysWithEntries={daysWithEntries} onSelect={selectDay} />

        {!JournalDay && placeholder ? placeholder : <div className="flex flex-col gap-3.5">
          {JournalDay ? (
            <JournalDay active={active} covered={covered || isMonthOpen || !!openDay || !!picking}
              diary={diary} today={today} request={activeRequest} placeholder={placeholder} onEntry={showEntry}
              onCheck={() => setPicking('step')} onPick={() => setPicking('tests')}>
              {composer}
            </JournalDay>
          ) : <>
            <DiaryStreak streak={streak} bonuses={profile.bonuses} />
            {composer}
          </>}
          {!placeholder && <>
            {todayEntries.length > 0 && (
              <EntryList entries={todayEntries} diary={diary} lock={lock} savedEntryId={savedEntryId} />
            )}
            {!(isTestSite && showComposer) && <AnalysisHint lock={lock} />}
            {!isTestSite && <AnalysisPath />}
            {winter && !question && !isTestSite && <WinterQuestion question={winter.question} />}
          </>}
        </div>}

        {/* НЕДАВНИЕ ДНИ */}
        {recentDays.length > 0 && (
          <section className="mt-6">
            <h3 className="ui-section-label mb-3"><ClayText text="Недавние" /></h3>
            <div className="flex flex-col gap-2">
              {recentDays.map(key => {
                const dayEntries = entriesByDay.get(key);
                const hasReply = dayEntries.some(e => e.portrait_match_explanation);
                return (
                  <button
                    key={key}
                    onClick={() => setOpenDay(key)}
                    className="clay-raised-sm w-full flex items-center gap-3 bg-rose-900 rounded-2xl px-4 py-3 text-left text-[var(--ui-text)]"
                  >
                    <span className="text-xs text-[var(--ui-secondary)] shrink-0 whitespace-nowrap first-letter:uppercase">
                      {format(parseISO(key), 'EEEEEE, d MMM', { locale: ru })}
                    </span>
                    <span className="flex-1 min-w-0 truncate">{dayEntries[0].event}</span>
                    {dayEntries.length > 1 && <span className="text-xs text-[var(--ui-secondary)] shrink-0">+{dayEntries.length - 1}</span>}
                    {hasReply && <MessageCircle size={16} className="shrink-0 text-emerald-500" aria-label="Есть ответ дневника" />}
                    <ChevronRight size={16} className="shrink-0 text-[var(--ui-muted)]" />
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {(picking || checkStep) && <TestPicker key={checkStep ? request.id : undefined} diary={diary}
        checkFirst={!isTestSite || checkStep || picking === 'step'} onClose={() => {
        setPicking(false);
        if (checkStep) setDismissedRequest(request.id);
      }} />}
      {isMonthOpen && (
        <MonthSheet
          winter={winter}
          today={today}
          daysWithEntries={daysWithEntries}
          onLoadMonth={loadMonth}
          reloadTick={reloadTick}
          onSelectDay={selectDay}
          onClose={() => setIsMonthOpen(false)}
        />
      )}

      {openDay && (
        <DaySheet
          key={openDay}
          linkedEntryId={linkedEntryId}
          day={openDay}
          entries={entriesByDay.get(openDay) || []}
          diary={diary}
          lock={lock}
          onNavigate={closeSheets}
          onClose={() => setOpenDay(null)}
        />
      )}
    </>
  );
}
