import { useEffect, useState } from 'react';
import { Copy, Download, Send } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import { api } from '../../utils/api';
import { currentUser } from '../../utils/platform';
import { daysLabel } from '../diary/utils';
import { certificateDesigns, certificateFor } from '../billing/certificateDesigns';
import { CertificateStyles } from '../billing/GiftCertificate';
import TelegramCertificate from '../billing/TelegramCertificate';
import { telegramPhoto } from '../billing/telegramPhoto';

const endpoint = '/api/admin/gifts';
const date = value => new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
const message = (error, fallback) => error.status && error.status !== 422 ? error.message : fallback;

async function renderGift({ days, style, to_name, from_name, link = null }) {
  const { drawCertificate } = await import('../billing/drawCertificate');
  const blob = await drawCertificate({ days, style, to: to_name, from: from_name, link });
  const file = new File([blob], `azbuka-premium-${days}.png`, { type: blob.type });
  return { file, url: URL.createObjectURL(file), days, link };
}

function GiftPage({ initial, close }) {
  const [gift, setGift] = useState(initial);
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [manualCopy, setManualCopy] = useState(false);
  const direct = Boolean(gift.recipient_id);
  const draft = !gift.id;

  useEffect(() => {
    if (initial.claimed_at) return;
    let active = true;
    renderGift(initial).then(result => {
      if (active) setImage(result);
      else URL.revokeObjectURL(result.url);
    }).catch(() => { if (active) setError('Не удалось подготовить картинку. Откройте сертификат ещё раз.'); });
    return () => { active = false; };
  }, [initial]);

  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    let issued = gift;
    let picture = image;
    try {
      if (draft) {
        issued = await api(endpoint, { method: 'POST', body: gift.request });
        setGift(issued);
        setImage(null);
        if (issued.claimed_at) return;
        picture = await renderGift(issued);
        setImage(picture);
      }
      if (direct && !issued.sent_at) {
        const body = await telegramPhoto(picture.url);
        const sent = await api(`${endpoint}/${issued.id}/telegram`, { method: 'POST', body });
        setGift(sent);
      }
    } catch (err) {
      setError(message(err, issued.id ? 'Подарок создан. Проверьте отправку в истории перед повтором.'
        : 'Не удалось подтвердить выпуск. Повторите попытку здесь или проверьте историю.'));
    } finally { setBusy(false); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(gift.link); setCopied(true); }
    catch { setManualCopy(true); }
  }

  const back = () => { if (!busy) close(!draft); };
  return <Page title={draft ? 'Проверка подарка' : 'Подарок Premium'} onBack={back}>
    <section className="certificate-page">
      <div className="ui-card">
        <p className="font-bold">Premium на {daysLabel(gift.days)} · {certificateDesigns[gift.style].name}</p>
        {direct ? <>
          {initial.name && <p className="[overflow-wrap:anywhere]">{initial.name}</p>}
          <p>Telegram ID {gift.recipient_id}</p>
        </> : <p>По ссылке · примет первый получатель</p>}
        {draft && <p className="ui-secondary">{direct
          ? 'После подтверждения бот отправит сертификат со ссылкой. Принять его сможет только этот человек.'
          : 'После подтверждения появятся QR-код и одноразовая ссылка. Вы сами отправите подарок.'}</p>}
        {gift.claimed_at ? <p role="status">Принят {date(gift.claimed_at)}</p>
          : gift.sent_at ? <p role="status">Отправлен в Telegram {date(gift.sent_at)}</p>
          : !draft && !busy && <p role="status">{direct ? 'Отправка не подтверждена' : 'Сертификат готов к отправке'}</p>}
      </div>
      {error && <p role="alert" className="ui-card">{error}</p>}
      {!gift.claimed_at && <>
        {image ? <img src={image.url} className="certificate-image" width="1200" height="1800"
          alt={draft ? 'Образец сертификата' : 'Сертификат с QR-кодом для активации'} />
          : !error && <p role="status">Готовим сертификат…</p>}
        {(draft || (direct && !gift.sent_at)) &&
          <button type="button" className="ui-button ui-button--primary" disabled={busy || !image} onClick={submit}>
            {direct && <Send size={18} />}
            {busy ? 'Выполняем…' : !draft ? 'Отправить в Telegram' : direct ? 'Создать и отправить' : 'Создать подарок'}
          </button>}
        {!draft && !busy && <>
          {image && !direct && currentUser()?.id > 0 && <TelegramCertificate admin giftId={gift.id} image={image} />}
          <button type="button" onClick={copy} className="ui-button ui-button--outline">
            <Copy size={18} /> {copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
          </button>
          {manualCopy && <input className="ui-input" aria-label="Ссылка на подарок" readOnly value={gift.link}
            onFocus={event => event.target.select()} />}
          {image && <a className="ui-button ui-button--outline" download={image.file.name} href={image.url}>
            <Download size={18} /> Скачать сертификат
          </a>}
        </>}
      </>}
      <button type="button" className="ui-button ui-button--secondary" disabled={busy} onClick={back}>
        {draft ? 'Изменить' : 'К подаркам'}
      </button>
    </section>
  </Page>;
}

function History({ open }) {
  const [page, setPage] = useState(null);
  const [before, setBefore] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api(before ? endpoint + '?before=' + before : endpoint)
      .then(data => { if (active) { setPage(data); setError(false); } })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [before, revision]);

  return <section className="ui-card mt-5 flex flex-col gap-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-bold text-lg"><ClayText text="Мои подарки" /></h3>
      <button type="button" className="text-sm font-semibold" onClick={() => setRevision(n => n + 1)}>Обновить</button>
    </div>
    {error ? <p role="alert">Не удалось загрузить историю. Нажмите «Обновить».</p>
      : !page ? <p role="status">Загружаем подарки…</p>
      : !page.gifts.length ? <p className="ui-secondary">Здесь появятся созданные вами сертификаты.</p>
      : page.gifts.map(item => <button type="button" key={item.id} className="certificate-entry" onClick={() => open(item)}>
        <img src={certificateDesigns[item.style].scene} width="64" height="64" alt="" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <b>{item.to_name || (item.recipient_id ? 'ID ' + item.recipient_id : 'По ссылке')} · {daysLabel(item.days)}</b>
          <span className="block ui-secondary">{date(item.created_at)} · {item.claimed_at ? 'Принят'
            : item.sent_at ? 'Отправлен' : item.recipient_id ? 'Без подтверждения' : 'Ждёт получателя'}</span>
        </span>
      </button>)}
    {page?.more && <button className="ui-button ui-button--outline" onClick={() => setBefore(page.gifts.at(-1).id)}>Показать предыдущие</button>}
    {before && <button className="ui-button ui-button--outline" onClick={() => setBefore(null)}>К последним</button>}
  </section>;
}

export default function AdminGifts() {
  const [direct, setDirect] = useState(true);
  const [identifier, setIdentifier] = useState('');
  const [days, setDays] = useState(30);
  const [style, setStyle] = useState('cocoa');
  const [to, setTo] = useState('');
  const [from, setFrom] = useState('Азбука Я');
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  async function review(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const username_or_id = identifier.trim();
      const request = { days, style, to_name: to.trim(), from_name: from.trim(), grant_id: crypto.randomUUID() };
      let name = '';
      if (direct) {
        const target = await api('/api/admin/access-target', { method: 'POST', body: { username_or_id } });
        if (Number(target.id) <= 0 || target.id === String(currentUser()?.id)) {
          setError('Выберите другой аккаунт Telegram.');
          return;
        }
        request.recipient = { username_or_id, expected_id: target.id };
        name = [target.name, target.username && '@' + target.username].filter(Boolean).join(' · ');
      }
      setSelected({ ...request, name, request, recipient_id: request.recipient?.expected_id });
    } catch (err) {
      setError(message(err, 'Проверьте @username или Telegram ID и попробуйте ещё раз.'));
    } finally { setBusy(false); }
  }

  function close(issued) {
    if (issued) {
      if (!selected.id) { setTo(''); setIdentifier(''); }
      setRevision(n => n + 1);
    }
    setSelected(null);
  }

  return <>
    <section className="ui-card">
      <h3 className="text-xl font-bold mb-1"><ClayText text="Подарки Premium" /></h3>
      <p className="ui-secondary mb-4">Без оплаты. Premium активируется, когда получатель примет подарок.</p>
      <form onSubmit={review}>
        <fieldset className="min-w-0 flex flex-col gap-4" disabled={busy}>
          <div className="ui-segmented" role="group" aria-label="Способ отправки">
            <button type="button" aria-pressed={direct} onClick={() => { setDirect(true); setError(''); }}>Через бота</button>
            <button type="button" aria-pressed={!direct} onClick={() => { setDirect(false); setError(''); }}>По ссылке</button>
          </div>
          {direct ? <label className="text-sm font-semibold">Получатель в Telegram
            <input className="ui-input mt-1" placeholder="@username или Telegram ID" autoCapitalize="none" autoComplete="off"
              value={identifier} onChange={event => { setIdentifier(event.target.value); setError(''); }} required />
          </label> : <p className="ui-secondary">Для передачи вручную, даже если получатель ещё не открывал «Азбуку».</p>}
          <fieldset>
            <legend className="font-semibold mb-2">Срок Premium</legend>
            <div className="ui-segmented grid! grid-cols-2">
              {[30, 90, 180, 360].map(n => <button key={n} type="button" aria-pressed={days === n}
                onClick={() => setDays(n)}>{daysLabel(n)}</button>)}
            </div>
          </fieldset>
          <CertificateStyles design={certificateFor({ previewDays: days, style })} onChoose={setStyle} disabled={busy} />
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm font-semibold">Для
              <input className="ui-input mt-1" placeholder="Имя" maxLength={20} autoComplete="off"
                value={to} onChange={e => setTo(e.target.value)} />
            </label>
            <label className="text-sm font-semibold">От
              <input className="ui-input mt-1" placeholder="Подпись" maxLength={20} autoComplete="off"
                value={from} onChange={e => setFrom(e.target.value)} />
            </label>
          </div>
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="ui-button ui-button--primary" disabled={busy || (direct && !identifier.trim())}>
            {busy ? 'Проверяем…' : direct ? 'Проверить получателя' : 'Посмотреть образец'}
          </button>
        </fieldset>
      </form>
    </section>
    <History key={revision} open={setSelected} />
    {selected && <GiftPage initial={selected} close={close} />}
  </>;
}
