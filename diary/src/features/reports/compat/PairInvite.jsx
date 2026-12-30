import { useEffect, useRef, useState } from 'react';
import Modal from '../../../components/Modal';
import Spinner from '../../../components/Spinner';
import { api } from '../../../utils/api';
import { invitationsPath, inviteUrl, roles } from './selection';
import InviteModal from './InviteModal';
import { deckFor, depths } from './conversationDeck';

export function SendInvite({ role, card, onClose, onJoin }) {
  const [code, setCode] = useState(null);
  const link=code && inviteUrl(location.origin,code);
  const [failed, setFailed] = useState(false);
  const request = useRef(null);
  useEffect(() => {
    let active = true;
    request.current ??= api(invitationsPath + '/invite', { method: 'POST',body:{role,card} });
    request.current.then(({ token }) => {
      if (active) setCode(token);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [role,card]);

  useEffect(()=>{
    if (!code) return;
    let active=true;
    async function check() {
      if(document.hidden)return;
      try {
        const {id}=await api(invitationsPath + '/status',{method:'POST',body:{token:code}});
        if(active && id) onJoin(id,card);
      } catch { /* Повторим при следующей проверке. */ }
    }
    const timer=setInterval(check,4500);
    document.addEventListener('visibilitychange',check);
    return ()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',check);};
  },[code,onJoin,card]);

  if (link) return <InviteModal link={link} onClose={onClose} title={role==='friend'?'Пригласить друга':'Пригласить партнёра'}
    shareText={card && 'Давай ответим на вопрос вдвоём в «Азбуке Я»'}
    description={card ? deckFor(card).questions[card.depth] + ' Отправь ссылку одному человеку. Вы станете друзьями и сможете получить общий отчёт.' :
      'Отправь личную ссылку. После подтверждения вы сможете отвечать на карточки вдвоём. Для совместимости нужны оба портрета личности.'}
    caption="Одно приглашение · действует 24 часа" />;
  return <Modal title="Приглашение" onClose={onClose}>
    {failed ? <p role="alert">Не удалось создать ссылку. Проверь подключение и попробуй ещё раз.</p> : <Spinner />}
  </Modal>;
}

async function resolve(token, accept) {
  if (!/^[\w-]{32}$/.test(token)) throw new Error('В ссылке не хватает кода. Попроси новое приглашение.');
  return api(invitationsPath + '/resolve', { method: 'POST', body: { token, accept } });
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
      const { id, status, card } = await resolve(token, true);
      if (status === 'accepted') await onJoin(id,card);
      else setMessage('Заявка отправлена. Чтобы снова открыть общий отчёт, нужно подтверждение друга.');
    } catch (error) {
      setMessage(error.message);
    } finally { setBusy(false); }
  };
  return <Modal title="Приглашение" onClose={onClose}>
    {message ? <p role="status">{message}</p> : sender ? <div className="ui-stack">
      <p><b>{sender.first_name || (sender.username ? '@' + sender.username : 'Пользователь Азбуки')}</b> приглашает тебя в пару для карточек и отчёта. Формат «{roles[sender.role]}».</p>
      {sender.card && <>
        <b>{deckFor(sender.card).questions[sender.card.depth]}</b>
        <p>Глубина «{depths[sender.card.depth]}». Вопрос можно будет пропустить.</p>
      </>}
      <p className="ui-secondary">Вы станете друзьями. Когда будут готовы оба портрета, каждый сможет получить общий отчёт. Дневники останутся личными.</p>
      <button className="ui-button ui-button--primary" disabled={busy} onClick={accept}>
        {busy ? 'Добавляю…' : 'Принять приглашение'}
      </button>
    </div> : <Spinner />}
  </Modal>;
}
