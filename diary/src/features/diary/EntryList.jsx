import { Fragment, useState, useLayoutEffect } from 'react';
import { Lock, ChevronRight } from '../../components/ClayIcon';
import EntryCard from './EntryCard';
import EntryForm from './EntryForm';
import { GuideStep } from '../guide/Guide';
import { analysisState } from './utils';
import { useAppNav, useErrorHandler } from '../../navigation/appNav';

const WebApp = window.Telegram.WebApp;

// Одна строка вместо замка на каждой записи: почему дневник молчит и что сделать
export function AnalysisHint({ lock, onNavigate }) {
  const { navigate, openBilling } = useAppNav();
  if (!lock?.text) return null;
  const go = () => {
    onNavigate?.();
    if (lock.action === 'billing') openBilling();
    else if (lock.action === 'bonuses') navigate({ tab: 'profile', page: 'bonuses' });
    else navigate({ tab: lock.action });
  };
  return (
    <button
      onClick={go}
      className="w-full mt-3 flex items-center gap-2 text-left text-sm text-[var(--ui-secondary)] active:opacity-70"
    >
      <Lock size={14} className="shrink-0" />
      <span className="flex-1">{lock.text}</span>
      <ChevronRight size={16} className="shrink-0" />
    </button>
  );
}

export default function EntryList({ entries, diary, lock, savedEntryId, guideAfterReply, onNavigate }) {
  const [editingId, setEditingId] = useState(null);
  const handleError = useErrorHandler();

  useLayoutEffect(() => {
    if (savedEntryId) document.getElementById(`diary-entry-${savedEntryId}`)?.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, [savedEntryId]);

  const confirmDelete = (entry) => {
    WebApp.showConfirm('Удалить запись? Её нельзя будет восстановить.', (confirmed) => {
      if (!confirmed) return;
      diary.deleteEntry(entry.id, entry.date).catch(() => WebApp.showAlert('Не удалось удалить запись.'));
    });
  };

  const retry = (entry) => {
    diary.retryAnalysis(entry.id).catch(err => handleError(err, 'Дневник сейчас не смог ответить. Попробуйте чуть позже.'));
  };

  return (
    <div className="flex flex-col gap-3">
      {entries.map((entry, index) => {
        const analysis = analysisState(entry, diary.isPending(entry.id), lock);
        return editingId === entry.id ? (
          <div key={entry.id} className="ui-card">
            <EntryForm
              initial={entry}
              draftKey={`edit:${entry.id}`}
              submitLabel="Отправить дневнику"
              onCancel={() => setEditingId(null)}
              onSubmit={async (text) => {
                await diary.updateEntry(entry, text);
                setEditingId(null);
              }}
            />
          </div>
        ) : (
          <Fragment key={entry.id}>
            <EntryCard
              entry={entry}
              newest={index === 0}
              diary={diary}
              onNavigate={onNavigate}
              analysis={analysis}
              scene={diary.pauseScene(entry.id)}
              onDelete={() => confirmDelete(entry)}
              onRetry={() => retry(entry)}
              onEdit={() => setEditingId(entry.id)}
              onAddition={(text) => diary.addAddition(entry, text)}
            />
            {index === 0 && guideAfterReply && <GuideStep onLeave={onNavigate}
              analysis={analysis === 'done' && !entry.portrait_match_explanation ? 'missing' : analysis} />}
          </Fragment>
        );
      })}
    </div>
  );
}
