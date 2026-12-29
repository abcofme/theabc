import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Plus } from '../../components/ClayIcon';
import Page from '../../components/Page';
import EntryList, { AnalysisHint } from './EntryList';
import EntryForm from './EntryForm';

// Прошлый день: его записи и возможность дописать то, что не успел
export default function DaySheet({ day, entries, diary, lock, onNavigate, onClose, linkedEntryId }) {
  const date = parseISO(day);
  const [composing, setComposing] = useState(false);
  const [savedEntryId, setSavedEntryId] = useState(linkedEntryId);

  const add = async (text, options) => {
    const id = await diary.addEntry(day, text, options);
    setSavedEntryId(id);
    setComposing(false);
  };

  return (
    <Page title={format(date, 'd MMMM yyyy, EEEEEE', { locale: ru })} onBack={onClose}>
      <div className="mb-4">
        {entries.length === 0 || composing ? <div className="ui-card dialog-box">
          <EntryForm pastDay draftKey={`new:${day}`} onSubmit={add} onCancel={entries.length > 0 ? () => setComposing(false) : undefined} />
          <AnalysisHint lock={lock} onNavigate={onNavigate} />
        </div> : <button type="button" onClick={() => setComposing(true)} className="ui-button ui-button--primary">
          <Plus size={20} /> Новый диалог
        </button>}
      </div>
      {entries.length > 0 && (
        <section className="flex flex-col gap-4">
          <EntryList entries={entries} diary={diary} lock={lock} savedEntryId={savedEntryId} />
          {!composing && <AnalysisHint lock={lock} onNavigate={onNavigate} />}
        </section>
      )}

    </Page>
  );
}
