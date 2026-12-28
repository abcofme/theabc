import { useRef, useState } from 'react';
import { currentUser } from '../../utils/platform';
import { useProfile } from '../../context/profile';
import { useAppNav } from '../../navigation/appNav';
import { readTextDraft, saveTextDraft } from './drafts';
import { appendDictated, useDictation } from './useDictation';
import { formatLeaves } from './utils';
import DictationField from './DictationField';
import { Chips } from './Reflection';
import ClayText from '../../components/ClayText';
import { DiaryTopicArt } from '../tests/DiaryTopicBanner';
import Page from '../../components/Page';

const feelings = ['Досада', 'Радость', 'Тревога', 'Злость', 'Облегчение', 'Усталость'];

export default function GuidedEntry({ focus, today, onSave, onClose, fromPicker }) {
  const { profile, isPremium } = useProfile();
  const { navigate } = useAppNav();
  const owner = currentUser()?.id;
  const key = `focus:${today}:${focus.test_id}:${focus.question}`;
  const [event, setEvent] = useState(() => readTextDraft(owner, key));
  const [reaction, setReaction] = useState(() => readTextDraft(owner, key + ':reaction'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const change = value => { setEvent(value); saveTextDraft(owner, key, value); };
  const react = value => { setReaction(value); saveTextDraft(owner, key + ':reaction', value); };
  const dictation = useDictation(phrase => change(appendDictated(event, phrase)));
  const locked = busy || dictation.busy;
  const price = profile.prices.diary_answer;
  const canAsk = isPremium || profile.balance >= price;
  const ready = !locked && event.trim() && reaction.trim();

  const submit = async analyze => {
    if (!ready || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await onSave(event.trim(), { reaction: reaction.trim(), focus, analyze });
      saveTextDraft(owner, key, '');
      saveTextDraft(owner, key + ':reaction', '');
      window.Telegram.WebApp.HapticFeedback?.notificationOccurred('success');
    } catch (err) {
      setError(err.message || 'Не удалось сохранить запись. Попробуй ещё раз.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  return <Page title="Запись в дневнике" onBack={() => !busy && onClose()}>
    <div className="journey-picker">
      <div className="journey-say">
        <DiaryTopicArt testId={focus.test_id} />
        <h3 className="text-xl font-bold text-balance">{focus.question}</h3>
      </div>
      <div className="ui-card journey-match">
        <ClayText as="label" htmlFor="journey-event" text="Что произошло?" />
        <DictationField dictation={dictation} disabled={busy}>
          <textarea id="journey-event" value={event} onChange={e => change(e.target.value)}
            className="ui-input" maxLength={12000} rows={3} disabled={busy} readOnly={dictation.busy}
            placeholder="Вспомни один момент из дня…" />
        </DictationField>
        <Chips label="Как ты на это реагируешь?" disabled={locked} options={feelings} value={reaction}
          onChange={option => react(option || '')} />
        <textarea aria-label="Своя реакция" value={reaction} onChange={e => react(e.target.value)}
          className="ui-input" maxLength={12000} rows={2} disabled={locked} placeholder="Можно написать своими словами" />
      </div>
      {error && <p className="ui-secondary" role="alert">{error}</p>}
      {!isPremium && <p className="ui-secondary">Запись бесплатна. Ответ дневника стоит {formatLeaves(price)}. На балансе {formatLeaves(profile.balance)}.</p>}
      {canAsk && <button type="button" className="ui-button ui-button--primary" disabled={!ready}
        onClick={() => submit(true)}>Сохранить и получить ответ</button>}
      <button type="button" className={`ui-button ui-button--${canAsk ? 'secondary' : 'primary'}`} disabled={!ready}
        onClick={() => submit(false)}>Просто сохранить</button>
      <button type="button" className="ui-button ui-button--quiet" disabled={locked}
        onClick={() => {
          onClose();
          if (!fromPicker) navigate({ tab: 'tests', testId: focus.test_id });
        }}>К другим вопросам</button>
    </div>
  </Page>;
}
