import { useEffect, useState } from 'react';
import { Copy, Send } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import { api } from '../../utils/api';
import { daysLabel } from '../diary/utils';
import { copyGiftLink } from './certificateDesigns';
import GiftCertificate from './GiftCertificate';

const WebApp = window.Telegram.WebApp;
const date = iso => new Date(iso).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });

function Gift({ gift }) {
  const [manualCopy, setManualCopy] = useState(false);
  const title = `Premium на ${daysLabel(gift.days)}`;
  const send = () => {
    const text = `Тебе в подарок ${title} в «Азбуке Я»! Открой ссылку и нажми «Принять подарок».`;
    WebApp.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(gift.link)}&text=${encodeURIComponent(text)}`);
  };
  const copy = async () => {
    try {
      await copyGiftLink(gift.link);
      WebApp.showAlert('Ссылка скопирована');
    } catch { setManualCopy(true); }
  };

  return <div className="flex flex-col gap-2">
    <div>
      <p className="font-semibold">{title}</p>
      <p className="ui-secondary">Оплачен {date(gift.created_at)}</p>
    </div>
    {gift.claimed_at ? <p className="text-sm text-[var(--ui-sage)]">Подарок принят {date(gift.claimed_at)}</p> : <>
      <GiftCertificate gift={gift} />
      <p className="ui-secondary mb-1">QR-код и ссылка ведут к одному подарку. Его получит тот, кто первым нажмёт «Принять подарок».</p>
      <button type="button" className="ui-button ui-button--outline" onClick={send}><Send size={18} /> Отправить только ссылку</button>
      <button type="button" className="ui-button ui-button--outline" onClick={copy}><Copy size={18} /> Скопировать ссылку</button>
      {manualCopy && <input className="ui-input" aria-label="Ссылка на подарок" readOnly value={gift.link} onFocus={e => e.target.select()} />}
    </>}
  </div>;
}

export default function GiftHistory({ paidGift }) {
  const [page, setPage] = useState(null);
  const [before, setBefore] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const onVisible = () => {
      if (document.visibilityState === 'visible') setRevision(n => n + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    api(before ? `/api/gifts?before=${before}` : '/api/gifts')
      .then(data => { if (active) { setPage(data); setError(false); } })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; document.removeEventListener('visibilitychange', onVisible); };
  }, [before, revision]);

  if (error) return <div className="ui-card" role="alert">
    <p>{paidGift && 'Платёж подтверждён. '}Не удалось загрузить подарки.</p>
    <button type="button" className="ui-button ui-button--outline mt-3" onClick={() => setRevision(n => n + 1)}>Повторить</button>
  </div>;
  if (!page?.gifts.length) return paidGift && !page ? <p role="status">Загружаем подарок…</p> : null;
  // Несколько заказов могут подтвердиться в другом порядке.
  const first = page.gifts.find(gift => gift.payment_id === paidGift) ?? page.gifts[0];
  const others = page.gifts.filter(gift => gift.id !== first.id);
  return <section className="ui-card flex flex-col gap-4">
    <h3 className="text-lg font-semibold"><ClayText text={first.link && !before ? 'Подарок готов' : 'Мои подарки'} /></h3>
    <Gift key={first.id} gift={first} />
    {others.map(gift => <details key={gift.id}>
      <summary className="ui-secondary py-2 cursor-pointer">{date(gift.created_at)} · {daysLabel(gift.days)} · {gift.claimed_at ? 'Принят' : 'Ждёт получателя'}</summary>
      <Gift gift={gift} />
    </details>)}
    {page.more && <button type="button" className="ui-button ui-button--outline" onClick={() => setBefore(page.gifts.at(-1).id)}>Предыдущие подарки</button>}
    {before && <button type="button" className="ui-button ui-button--outline" onClick={() => setBefore(null)}>К последним подаркам</button>}
  </section>;
}
