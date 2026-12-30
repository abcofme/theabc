import { useEffect, useRef, useState } from 'react';
import { Send } from '../../components/ClayIcon';
import { api } from '../../utils/api';
import { isTelegram } from '../../utils/platform';

const WebApp = window.Telegram.WebApp;
const nativePicker = isTelegram && WebApp.shareMessage && WebApp.isVersionAtLeast?.('8.0');

// Сохраняем исходный PNG для печати. Для Telegram сжимаем готовую картинку
// без изменения размера и полей QR-кода, укладываясь в общий лимит API.
async function telegramPhoto(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  canvas.getContext('2d').drawImage(img, 0, 0);
  for (const quality of [0.92, 0.82, 0.7]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob?.type === 'image/jpeg' && blob.size <= 512 * 1024) return blob;
  }
  throw new Error('JPEG');
}

export default function TelegramCertificate({ giftId, image, disabled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copyReady, setCopyReady] = useState(false);
  const prepared = useRef(null);
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const send = async () => {
    if (busy || disabled) return;
    if (copyReady) {
      WebApp.openTelegramLink(image.link.split('?')[0]);
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    const forward = 'Сертификат со ссылкой в чате с ботом. Перешли сообщение получателю вместе с подписью.';
    try {
      if (!prepared.current || prepared.current.expires * 1000 <= Date.now() + 3000) {
        const body = await telegramPhoto(image.url);
        if (!active.current) return;
        const result = await api(`/api/gifts/${giftId}/telegram?prepare=${Boolean(nativePicker)}`, { method: 'POST', body });
        if (!active.current) return;
        prepared.current = result;
      }
      if (!nativePicker || !prepared.current.prepared_id) {
        setCopyReady(true);
        setNotice(forward);
        return;
      }
      const sent = await new Promise(resolve => WebApp.shareMessage(prepared.current.prepared_id, resolve));
      setNotice(sent ? 'Сертификат и ссылка отправлены.' : forward);
    } catch (e) {
      if (prepared.current?.prepared_id) setNotice(forward);
      else setError(e.status ? e.message : 'Не удалось подготовить сообщение. Попробуй ещё раз или отправь ссылку отдельно.');
    } finally { setBusy(false); }
  };

  return <>
    <button type="button" className="ui-button ui-button--primary" disabled={busy || disabled} onClick={send}>
      <Send size={18} /> {busy ? 'Готовим сообщение…' : copyReady ? 'Открыть чат с ботом'
        : nativePicker ? 'Отправить в Telegram' : 'Получить в Telegram'}
    </button>
    {error ? <p role="alert">{error}</p> : <p className="ui-secondary" role="status">{notice || (nativePicker
      ? 'В чате с ботом останется копия. Выбери получателя, и он получит картинку со ссылкой на активацию.'
      : 'Бот пришлёт тебе картинку и ссылку одним сообщением. Перешли его получателю.')}</p>}
  </>;
}
