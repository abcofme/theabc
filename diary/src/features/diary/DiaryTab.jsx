import { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { ru } from 'date-fns/locale';
import { MessageCircle, ChevronRight } from '../../components/ClayIcon';
import { useProfile } from '../../context/profile';
import { opensDayDraft } from '../../navigation/routes';
import useDiary from './useDiary';
import EntryList, { AnalysisHint } from './EntryList';
import EntryForm from './EntryForm';
import { EntryAdditions } from './EntryAddition';
import { entryDraftKey } from './drafts';
import { currentUser } from '../../utils/platform';
import { recordDay, setJourney } from '../path/journey';
import { nightForEntry } from '../path/night/link';
import MonthSheet from './MonthSheet';
import DaySheet from './DaySheet';
import ScreenState from '../../components/ScreenState';
import ClayText from '../../components/ClayText';
import { dayKey, analysisLock, newestEntryFirst } from './utils';
import { lazyScreen } from '../../components/lazyScreen';
import JournalHeader from './JournalHeader';
import { ChatJournal } from './modes/ChatJournal';
import JournalDay from './WeekProgress';
import Page from '../../components/Page';
import ReplyStep from './ReplyStep';
import './diary-today.css';
import './journey.css';

const ModeButtons = lazy(() => import('./modes/ModeButtons'));
const DiaryGuide = lazy(() => import('../quest/Quest'));
const TestPicker = lazyScreen(() => import('./PersonalPicker'));

// Дневник открывается на сегодняшнем дне: что произошло сегодня, ответ дневника и неделя вокруг.
export default function DiaryTab({ active, covered, today, winter, isMonthOpen, setIsMonthOpen, request, guide, journeyActive }) {
  const { profile } = useProfile();
  const [reloadTick, setReloadTick] = useState(0);
  const diary = useDiary(today);
  const { entries, overviewStatus, loadOverview, loadMonth } = diary;

  const [openDay, setOpenDay] = useState(null);
  const [linkedEntryId, setLinkedEntryId] = useState(null);
  const [isComposerOpen, setIsComposerOpen] = useState('initial');
  const [dismissedRequest, setDismissedRequest] = useState(null);
  const [picking, setPicking] = useState(false);
  const activeRequest = request?.date === today && request.id !== dismissedRequest ? request : null;
  const compose = activeRequest?.compose;
  const topicEntryId = activeRequest?.topicEntryId;
  const discussion = activeRequest?.discussion;
  const checkStep = activeRequest?.checkStep && overviewStatus === 'ready';
  const focus = activeRequest?.focus;
  const question = focus?.question || activeRequest?.question;
  const card = activeRequest?.card;
  const plainDraft = opensDayDraft(activeRequest);
  const draftKey = discussion ? `discussion:${today}:${discussion.testId}:${discussion.progressId}:${discussion.slot}`
    : card && !focus ? `card:${today}:${card}` : entryDraftKey(today, focus);
  const [savedEntryId, setSavedEntryId] = useState(null);

  const checking = (checkStep || picking === 'step') && diary.pendingStep;
  const closeTask = () => {
    setPicking(false);
    if (checkStep) setDismissedRequest(request.id);
  };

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
  }, [loadOverview, reloadTick, topicEntryId]);

  const entriesByDay = useMemo(() => {
    const map = new Map();
    entries.forEach(e => map.set(e.date, [...(map.get(e.date) || []), e]));
    map.forEach(list => list.sort(newestEntryFirst));
    return map;
  }, [entries]);
  const daysWithEntries = useMemo(() => new Set(entriesByDay.keys()), [entriesByDay]);

  const todayEntries = entriesByDay.get(today) || [];
  const showComposer = !topicEntryId && (todayEntries.length === 0 || !!question || compose ||
    (isComposerOpen === 'initial' ? !todayEntries.some(e => diary.isPending(e.id)) : isComposerOpen));
  const diaryCovered = covered || isMonthOpen || !!openDay || !!picking || !!checking;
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
    if (guide?.run.stage === 'answer' && guide.run.entryId === entry.id) guide.pause();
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

  const addEntry = async (date, text, options, key = entryDraftKey(date)) => {
    const owner = currentUser()?.id;
    const night = nightForEntry(owner, date, key, text);
    const id = await diary.addEntry(date, text, options);
    if (night && id && owner === currentUser()?.id) recordDay(date, { ...night, nightEntryId:id });
    return id;
  };

  const addToday = async (text, options) => {
    const id = await addEntry(today, text, options, draftKey);
    setSavedEntryId(id);
    closeComposer(true);
  };

  const placeholder = overviewStatus === 'loading' ? (
    <ScreenState loading title="Загружаем записи…" />
  ) : overviewStatus === 'error' ? (
    <ScreenState error title="Не удалось загрузить дневник" onRetry={() => setReloadTick(t => t + 1)} />
  ) : null;

  const openMode = diaryMode => {
    if (topicEntryId) setDismissedRequest(request.id);
    setJourney({ diaryMode, guideHidden: true });
    setIsComposerOpen(true);
    guide?.pause();
  };

  const visibleEntries = journeyActive && guide?.run.stage === 'answer'
    ? todayEntries.filter(row => row.id !== guide.run.entryId) : todayEntries;
  const composer = guide ? (
    <Suspense fallback={<ScreenState loading />}>
      <DiaryGuide guide={guide} openMode={openMode} active={active} covered={diaryCovered} today={today} diary={diary}
        saveTopic={async (text, options) => setSavedEntryId(await diary.addEntry(today, text, options))} />
    </Suspense>
  ) : <>
    {!showComposer && <Suspense fallback={<ScreenState loading />}>
      <ModeButtons compact choose={openMode} />
    </Suspense>}
    {showComposer && (
      <div className="ui-card dialog-box">
        <EntryForm
          journal
          discussion={discussion}
          suppressChatOpen={!!request?.discussion && request.id === dismissedRequest}
          active={active}
          key={discussion || question || card || activeRequest?.freshDraft ? request.id : today}
          cardQuestion={card ? question : undefined}
          askBeforeAnalysis
          plainDraft={plainDraft}
          scrollRequestId={compose ? request.id : undefined}
          scrollToDialog={isComposerOpen === true}
          quick={!!focus || (!question && !todayEntries.length)}
          rows={winter ? 4 : 6}
          draftKey={draftKey}
          question={question}
          focus={focus}
          onSubmit={addToday}
          onCancel={discussion || question || (todayEntries.length > 0 && isComposerOpen !== 'initial') ? () => closeComposer() : undefined}
        />
      </div>
    )}
  </>;

  const screen = (
    <>
      <div className="app-screen diary-today flex flex-col flex-1" data-journal style={winter && isMonthOpen ? { display: 'none' } : undefined}>
        <JournalHeader active={active && !diaryCovered} today={today} winter={winter} onCalendar={() => setIsMonthOpen(true)}
          daysWithEntries={daysWithEntries} onSelect={selectDay} />

        <div className="journal-body">
          <JournalDay active={active} covered={diaryCovered}
            diary={diary} today={today} request={activeRequest} guided={journeyActive} placeholder={placeholder} onEntry={showEntry}
            onPause={guide?.pause}
            onCheck={() => setPicking('step')} onPick={() => setPicking('tests')}>
            {composer}
          </JournalDay>
          {!placeholder && <>
            {visibleEntries.length > 0 && (
              <section className="mt-2">
                <h2 className="ui-section-label mb-3"><ClayText text="Записи за сегодня" /></h2>
                <EntryList entries={visibleEntries} diary={guide ? { ...diary, guideEntryId:guide.run.entryId } : diary} lock={lock}
                  topicEntryId={topicEntryId} savedEntryId={savedEntryId} />
              </section>
            )}
            {!guide && !showComposer && <AnalysisHint lock={lock} />}
          </>}
        </div>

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

      {checking && <Page title="Моё задание" onBack={closeTask}>
        <div className="journey-picker">
          <ReplyStep key={checking.id} entry={checking} diary={diary} showStep onFinished={action => { if (action !== 'attempt') closeTask(); }} />
          <button type="button" className="ui-button ui-button--quiet" onClick={closeTask}>В дневник</button>
        </div>
      </Page>}
      {picking === 'tests' && <TestPicker diary={diary} onClose={closeTask} />}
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
          addEntry={addEntry}
          lock={lock}
          onNavigate={closeSheets}
          onClose={() => setOpenDay(null)}
        />
      )}
    </>
  );
  return <ChatJournal.Provider value={{
    today, winter, daysWithEntries, onSelect: selectDay,
    onCalendar: () => { setOpenDay(null); setIsMonthOpen(true); },
  }}><EntryAdditions diary={diary}>{screen}</EntryAdditions></ChatJournal.Provider>;
}
