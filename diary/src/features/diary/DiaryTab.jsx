import { useState, useEffect, useMemo } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarDays, Flame, Plus, MessageCircle, ChevronRight } from '../../components/ClayIcon';
import { useProfile } from '../../context/profile';
import useDiary from './useDiary';
import { WinterHeader, WinterQuestion } from '../winter/WinterDecor';
import WeekStrip from './WeekStrip';
import EntryList, { AnalysisHint } from './EntryList';
import EntryForm from './EntryForm';
import MonthSheet from './MonthSheet';
import DaySheet from './DaySheet';
import ScreenState from '../../components/ScreenState';
import ClayText from '../../components/ClayText';
import AnalysisPath from './AnalysisPath';
import { dayKey, plural, analysisLock, newestEntryFirst } from './utils';

// Дневник открывается на сегодняшнем дне: что произошло сегодня, ответ дневника и неделя вокруг.
export default function DiaryTab({ today, winter, isMonthOpen, setIsMonthOpen, request }) {
  const { profile } = useProfile();
  const [reloadTick, setReloadTick] = useState(0);
  const diary = useDiary(today);
  const { entries, streak, overviewStatus, loadOverview, loadMonth } = diary;

  const [openDay, setOpenDay] = useState(null);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [dismissedQuestion, setDismissedQuestion] = useState(null);
  const question = request?.date === today && request.id !== dismissedQuestion ? request.question : null;
  const [savedEntryId, setSavedEntryId] = useState(null);

  const lock = analysisLock(profile);
  const showPath = lock?.action === 'tests';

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
  const showComposer = todayEntries.length === 0 || isComposerOpen || !!question;
  const recentDays = Array.from({ length: 6 }, (_, i) => dayKey(subDays(parseISO(today), i + 1)))
    .filter(key => entriesByDay.has(key))
    .slice(0, 3);

  const selectDay = (key) => {
    if (key === today) {
      setOpenDay(null);
      setIsMonthOpen(false);
    } else {
      setOpenDay(key);
    }
  };

  // Подсказка ведёт на другую вкладку — закрываем открытые поверх дневника экраны
  const closeSheets = () => {
    setOpenDay(null);
    setIsMonthOpen(false);
  };

  const closeComposer = () => {
    setIsComposerOpen(false);
    if (question) setDismissedQuestion(request.id);
  };

  const addToday = async (text) => {
    const id = await diary.addEntry(today, text);
    setSavedEntryId(id);
    closeComposer();
  };

  const streakBadge = streak >= 2 && (
    <span className="flex items-center gap-1 ui-action-surface text-xs font-bold px-2 py-1 rounded-lg">
      <Flame size={14} /> {streak} {plural(streak, ['день', 'дня', 'дней'])} подряд
    </span>
  );

  return (
    <>
      <div className="app-screen flex flex-col flex-1" style={winter && isMonthOpen ? { display: 'none' } : undefined}>
        {winter ? <WinterHeader today={today} onClick={() => setIsMonthOpen(true)} /> : (
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="screen-title"><ClayText text="Сегодня" /></h1>
                {streakBadge}
              </div>
              <p className="text-sm text-[var(--ui-secondary)] mt-0.5"><ClayText text={format(parseISO(today), 'EEEE, d MMMM', { locale: ru })} /></p>
            </div>
            <button
              onClick={() => setIsMonthOpen(true)}
              aria-label="Открыть календарь"
              className="ui-icon-button clay-raised-sm bg-rose-900 shrink-0"
            >
              <CalendarDays size={24} />
            </button>
          </div>
        )}

        <WeekStrip today={today} daysWithEntries={daysWithEntries} onSelect={selectDay} />

        {winter && streakBadge && <div className="self-start mb-4">{streakBadge}</div>}
        {showPath && <div className="mb-4"><AnalysisPath onNavigate={closeSheets} /></div>}

        {overviewStatus === 'loading' ? (
          <ScreenState loading title="Загружаем записи…" />
        ) : overviewStatus === 'error' ? (
          <ScreenState error title="Не удалось загрузить дневник" onRetry={() => setReloadTick(t => t + 1)} />
        ) : (
          <div className="flex flex-col gap-4">
            {!showComposer && (
              <button type="button" onClick={() => setIsComposerOpen(true)} className="ui-button ui-button--primary">
                <Plus size={20} /> Записать событие
              </button>
            )}
            {showComposer && (
              <div className="ui-card winter-composer">
                <EntryForm
                  key={today}
                  rows={winter ? 4 : 6}
                  draftKey={`new:${today}`}
                  question={question}
                  onSubmit={addToday}
                  onCancel={todayEntries.length > 0 || question ? closeComposer : undefined}
                />
              </div>
            )}
            {winter && !question && <WinterQuestion question={winter.question} />}
            {!winter && todayEntries.length === 0 && (
              <p className="diary-tagline"><ClayText text="Дневник с уникальной психологической системой" /></p>
            )}
            <EntryList entries={todayEntries} diary={diary} lock={lock} savedEntryId={savedEntryId} />
            <AnalysisHint lock={showPath ? null : lock} />
          </div>
        )}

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
