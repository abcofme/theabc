import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Plus } from '../../components/ClayIcon';
import Page from '../../components/Page';
import EntryList, { AnalysisHint } from './EntryList';
import EntryForm from './EntryForm';
import AnalysisPath from './AnalysisPath';
import { isTestSite } from '../../utils/platform';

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
        {entries.length === 0 || composing ? <div className={isTestSite ? 'ui-card dialog-box' : 'ui-card'}>
          <EntryForm pastDay draftKey={`new:${day}`} onSubmit={add} onCancel={entries.length > 0 ? () => setComposing(false) : undefined} />
          {isTestSite && <AnalysisHint lock={lock} onNavigate={onNavigate} />}
        </div> : <button type="button" onClick={() => setComposing(true)} className="ui-button ui-button--primary">
          <Plus size={20} /> {isTestSite ? 'Новый диалог' : 'Записать событие'}
        </button>}
      </div>
      {entries.length > 0 ? (
        <section className="flex flex-col gap-4">
          <EntryList entries={entries} diary={diary} lock={lock} savedEntryId={savedEntryId} onNavigate={onNavigate} />
          {(!isTestSite || !composing) && <AnalysisHint lock={lock} onNavigate={onNavigate} />}
          {!isTestSite && <AnalysisPath onNavigate={onNavigate} />}
        </section>
      ) : (
        !isTestSite && <p className="text-[var(--ui-secondary)] text-center py-6">В этот день записей нет</p>
      )}

    </Page>
  );
}
