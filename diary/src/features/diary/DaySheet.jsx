import { useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Plus } from '../../components/ClayIcon';
import Page from '../../components/Page';
import EntryList, { AnalysisHint } from './EntryList';
import EntryForm from './EntryForm';
import { lazyScreen } from '../../components/lazyScreen';
import dayIcon from '../../assets/reports/memory-calendar.webp';

const DayMap = lazyScreen(() => import('./DayMap'));

// Прошлый день: его записи и возможность дописать то, что не успел
export default function DaySheet({ day, entries, diary, addEntry, lock, onNavigate, onClose, linkedEntryId }) {
  const date = parseISO(day);
  const [mapOpen, showMap] = useState(false);
  const editor = useRef(null);
  const follow = entry => {
    showMap(false);
    if (!entry) setComposing(true);
    requestAnimationFrame(() => {
      const target = entry ? document.getElementById('diary-entry-' + entry.id) : editor.current;
      target?.scrollIntoView({ block:'start' });
    });
  };
  const [composing, setComposing] = useState(false);
  const [savedEntryId, setSavedEntryId] = useState(linkedEntryId);

  const add = async (text, options) => {
    const id = await addEntry(day, text, options);
    setSavedEntryId(id);
    setComposing(false);
  };

  return (
    <Page title={format(date, 'd MMMM yyyy, EEEEEE', { locale: ru })} onBack={onClose}>
      <button type="button" aria-haspopup="dialog" className="ui-button ui-button--secondary mb-3"
        onClick={() => showMap(true)}><img alt="" src={dayIcon} width="31" height="31" />Карта дня</button>
      <div className="mb-4" ref={editor}>
        {entries.length === 0 || composing ? <div className="ui-card dialog-box">
          <EntryForm pastDay draftKey={`new:${day}`} onSubmit={add} onCancel={entries.length > 0 ? () => setComposing(false) : undefined} />
          {import.meta.env.BASE_URL !== '/test/' && <AnalysisHint lock={lock} onNavigate={onNavigate} />}
        </div> : <button type="button" onClick={() => setComposing(true)} className="ui-button ui-button--primary">
          <Plus size={20} />{import.meta.env.BASE_URL === '/test/' ? ' Новая запись' : ' Новый диалог'}
        </button>}
      </div>
      {entries.length > 0 && (
        <section className="flex flex-col gap-4">
          <EntryList entries={entries} diary={diary} lock={lock} savedEntryId={savedEntryId} />
          {!composing && <AnalysisHint lock={lock} onNavigate={onNavigate} />}
        </section>
      )}

      {mapOpen && <DayMap day={day} entries={entries} onClose={() => showMap(false)}
        onEntry={follow} onWrite={() => follow(null)} />}
    </Page>
  );
}
