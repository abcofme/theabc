import { useEffect, useRef, useState } from 'react';
import Modal from '../../../components/Modal';
import Spinner from '../../../components/Spinner';
import { api } from '../../../utils/api';
import { inviteUrl } from './selection';
import InviteModal from './InviteModal';

export function SendInvite({ onClose, onExample }) {
  const [link, setLink] = useState('');
  const [failed, setFailed] = useState(false);
  const request = useRef(null);
  useEffect(() => {
    let active = true;
    request.current ??= api('/api/test-friends/invite', { method: 'POST' });
    request.current.then(({ token }) => {
      if (active) setLink(inviteUrl(location.origin, token));
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const example = <button className="ui-button ui-button--quiet" onClick={onExample}>Попробовать с Аней · пример</button>;
  if (link) return <InviteModal link={link} onClose={onClose} title="Друг или партнёр"
    description="Другу нужен свой вход в макет. После подтверждения вы появитесь рядом."
    caption="Одно приглашение · действует 24 часа" extra={example} />;
  return <Modal title="Приглашение" onClose={onClose}>
    {failed ? <p role="alert">Не удалось создать ссылку. Проверь подключение и попробуй ещё раз.</p> : <Spinner />}
    {example}
  </Modal>;
}

async function resolve(token, accept) {
  if (!/^[\w-]{32}$/.test(token)) throw new Error('В ссылке не хватает кода. Попроси новое приглашение.');
  return api('/api/test-friends/resolve', { method: 'POST', body: { token, accept } });
}

export function ReceiveInvite({ token, onClose, onJoin }) {
  const [sender, setSender] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    resolve(token, false)
      .then(data => { if (active) setSender(data); })
      .catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [token]);

  const accept = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { id, status } = await resolve(token, true);
      if (status === 'accepted') onJoin(id);
      else setMessage('Заявка отправлена. Чтобы снова открыть общий отчёт, нужно подтверждение друга.');
    } catch (error) {
      setMessage(error.message);
    } finally { setBusy(false); }
  };
  return <Modal title="Приглашение" onClose={onClose}>
    {message ? <p role="status">{message}</p> : sender ? <div className="ui-stack">
      <p><b>{sender.first_name} @{sender.username}</b> предлагает узнать вашу совместимость.</p>
      <p className="ui-secondary">Вы появитесь друг у друга в друзьях. Общий отчёт доступен обоим. Личные записи останутся у каждого в своём дневнике.</p>
      <button className="ui-button ui-button--primary" disabled={busy} onClick={accept}>
        {busy ? 'Добавляю…' : 'Принять приглашение'}
      </button>
    </div> : <Spinner />}
  </Modal>;
}
