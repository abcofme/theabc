import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Plus } from '../../components/ClayIcon';
import Page from '../../components/Page';
import EntryList, { AnalysisHint } from './EntryList';
import EntryForm from './EntryForm';
import AnalysisPath from './AnalysisPath';
import { useGuide } from '../guide/context';
import { GuideStep } from '../guide/Guide';

// Прошлый день: его записи и возможность дописать то, что не успел
export default function DaySheet({ day, entries, diary, lock, onNavigate, onClose }) {
  const date = parseISO(day);
  const [composing, setComposing] = useState(false);
  const [savedEntryId, setSavedEntryId] = useState(null);
  const guide = useGuide();
  const showComposer = entries.length === 0 || composing;
  const guideAfterReply = !showComposer && guide?.route.lastId === entries[0]?.id;

  const add = async (text) => {
    const id = await diary.addEntry(day, text);
    setSavedEntryId(id);
    setComposing(false);
  };

  return (
    <Page title={format(date, 'd MMMM yyyy, EEEEEE', { locale: ru })} onBack={onClose}>
      <div className="mb-4">
        {showComposer && guide && <div className="mb-4"><GuideStep composing onLeave={onNavigate} /></div>}
        {showComposer ? <div className="ui-card">
          <EntryForm draftKey={`new:${day}`} onSubmit={add} onCancel={entries.length > 0 ? () => setComposing(false) : undefined} />
        </div> : <button type="button" onClick={() => setComposing(true)} className="ui-button ui-button--primary"><Plus size={20} /> Записать событие</button>}
      </div>
      {entries.length > 0 ? (
        <section className="flex flex-col gap-4">
          <EntryList entries={entries} diary={diary} lock={lock} savedEntryId={savedEntryId} guideAfterReply={guideAfterReply} onNavigate={onNavigate} />
          <AnalysisHint lock={lock} onNavigate={onNavigate} />
          <AnalysisPath onNavigate={onNavigate} />
        </section>
      ) : (
        <p className="text-[var(--ui-secondary)] text-center py-6">В этот день записей нет</p>
      )}

    </Page>
  );
}
