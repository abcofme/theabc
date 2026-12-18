import { useState } from 'react';
import { BalanceLeaf } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { useProfile } from '../../context/profile';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { formatLeaves } from '../diary/utils';
import { AdminRow } from './AdminReport';

function recipient(target) {
  return [target.name, target.username && '@' + target.username, 'ID ' + target.id].filter(Boolean).join(' · ');
}

export default function AdminLeafGrant() {
  const { refreshProfile } = useProfile();
  const [identifier, setIdentifier] = useState('');
  const [amount, setAmount] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const count = Number(amount);
  const valid = /^\d+$/.test(amount) && count > 0 && count < 2 ** 31;
  const displayedTarget = preview?.target ?? feedback?.target;

  async function checkRecipient(event) {
    event.preventDefault();
    if (busy || !identifier.trim() || !valid) return;
    setBusy(true);
    setFeedback(null);
    try {
      const username_or_id = identifier.trim();
      const target = await api('/api/admin/access-target', { method: 'POST', body: { username_or_id } });
      setPreview({
        target,
        request: { username_or_id, expected_id: target.id, amount: count, grant_id: crypto.randomUUID() },
      });
    } catch (error) {
      setFeedback({ error: true, text: error.status ? error.message : 'Не удалось проверить получателя. Попробуйте ещё раз.' });
    } finally {
      setBusy(false);
    }
  }

  async function grant() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { target, credited } = await api('/api/admin/grant-leaves', { method: 'POST', body: preview.request });
      const status = credited ? 'Начислено' : 'Уже начислено';
      setFeedback({ text: `${status} ${formatLeaves(preview.request.amount)}`, target });
      setPreview(null);
      setIdentifier('');
      setAmount('');
      if (target.id === String(currentUser()?.id)) refreshProfile();
    } catch (error) {
      setFeedback({ error: true, text: error.status && error.status < 500 ? error.message
        : 'Не удалось подтвердить начисление. Нажмите «Начислить» ещё раз. Листики зачислятся только один раз.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ui-card mb-6 flex flex-col gap-4" aria-labelledby="grant-leaves-title">
      <h3 id="grant-leaves-title" className="text-xl font-bold flex items-center gap-2">
        <BalanceLeaf size={24} />
        <ClayText text="Начисление листиков" />
      </h3>
      {displayedTarget && (
        <div role="status" className="rounded-xl bg-[var(--ui-subtle)] p-3">
          {feedback?.target && <p className="font-semibold">{feedback.text}</p>}
          <p className="[overflow-wrap:anywhere]">{recipient(displayedTarget)}</p>
          <AdminRow label="На балансе" value={formatLeaves(displayedTarget.balance)} />
        </div>
      )}
      {preview ? (
        <div className="flex flex-col gap-3">
          <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={grant}>
            {busy ? 'Начисляем…' : `Начислить ${formatLeaves(preview.request.amount)}`}
          </button>
          <button type="button" className="ui-button ui-button--secondary" disabled={busy}
            onClick={() => { setPreview(null); setFeedback(null); }}>Изменить</button>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={checkRecipient} onChange={() => setFeedback(null)}>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Получатель
            <input className="ui-input" placeholder="@username или ID пользователя" autoCapitalize="none" autoComplete="off"
              value={identifier} onChange={event => setIdentifier(event.target.value)} disabled={busy} required />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Количество листиков
            <input className="ui-input" inputMode="numeric" placeholder="Например, 500" value={amount}
              onChange={event => setAmount(event.target.value)} disabled={busy} required />
            {amount && !valid && <span role="alert">{count >= 2 ** 31
              ? 'Слишком много листиков.' : 'Введите целое число больше нуля.'}</span>}
          </label>
          <button type="submit" className="ui-button ui-button--primary" disabled={busy || !identifier.trim() || !valid}>
            {busy ? 'Проверяем…' : 'Проверить получателя'}
          </button>
        </form>
      )}
      {feedback?.error && <p role="alert" className="ui-secondary">{feedback.text}</p>}
    </section>
  );
}
