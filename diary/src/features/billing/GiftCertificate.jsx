import { useEffect, useState } from 'react';
import { ChevronRight, Download, Send } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { daysLabel } from '../diary/utils';
import { currentUser } from '../../utils/platform';
import { certificateDesigns, certificateFor, certificateShare, readCertificateStyle, saveCertificateStyle } from './certificateDesigns';
import TelegramCertificate from './TelegramCertificate';
import './gift-certificate.css';

export function CertificateStyles({ design, onChoose, disabled }) {
  return <fieldset className="certificate-styles" disabled={disabled}>
    <legend>Выбери сертификат</legend>
    <div>
      {Object.entries(certificateDesigns).map(([key, item]) =>
        <button key={key} type="button" aria-pressed={key === design.style} onClick={() => onChoose(key)}>
          <img src={item.scene} alt="" width="80" height="80" />
          {item.name}
        </button>)}
    </div>
  </fieldset>;
}

export default function GiftCertificate({ previewDays, gift, style, onChoose, disabled }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(() => readCertificateStyle(gift?.payment_id));
  const design = certificateFor({ previewDays, gift, style: gift ? saved : style });
  const choose = key => {
    if (!gift) return onChoose(key);
    setSaved(key);
    saveCertificateStyle(gift.payment_id, key);
  };
  if (!design) return null;

  return <>
    {!gift && <CertificateStyles design={design} onChoose={choose} disabled={disabled} />}
    <button type="button" className="certificate-entry" disabled={disabled} onClick={() => setOpen(true)}>
      <img src={design.scene} width="64" height="64" alt="" />
      <span className="flex-1">
        <b className="block text-balance">Сертификат {design.term}</b>
        <span className="ui-secondary">{gift ? 'Выбрать и отправить' : 'Посмотреть образец'}</span>
      </span>
      <ChevronRight size={18} />
    </button>
    {open && <CertificatePage design={design} giftId={gift?.id} onChoose={choose} close={() => setOpen(false)} />}
  </>;
}

function CertificatePage({ design, giftId, onChoose, close }) {
  const { days, link, style } = design;
  const [to, setTo] = useState('');
  const [from, setFrom] = useState('');
  const [image, setImage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [shareError, setShareError] = useState(false);

  useEffect(() => {
    let active = true;
    // Просмотр и скачивание локальны. Отправка в Telegram только по отдельной кнопке.
    const timer = setTimeout(async () => {
      try {
        const { drawCertificate } = await import('./drawCertificate');
        if (!active) return;
        const blob = await drawCertificate({ days, link, style, to, from });
        if (!active) return;
        const file = new File([blob], `azbuka-premium-${days}.png`, { type: blob.type });
        const url = URL.createObjectURL(file);
        setImage({ file, url, to, from, link, days, style });
      } catch {
        if (active) setFailed(true);
      }
    }, to || from ? 180 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [days, link, style, to, from, revision]);

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url);
  }, [image]);

  const ready = image && image.style === style && image.to === to && image.from === from && image.link === link && image.days === days;
  const payload = image && link && certificateShare(image.file, days, link);
  const share = async () => {
    setShareError(false);
    try { await navigator.share(payload); }
    catch (error) { if (error.name !== 'AbortError') setShareError(true); }
  };
  return <Page title={link ? 'Твой сертификат' : 'Образец сертификата'} onBack={close}>
    <div className="certificate-page">
      <CertificateStyles design={design} onChoose={onChoose} />
      {failed ? <div className="ui-card" role="alert">
        <p>Не удалось создать сертификат. {link && 'Можно вернуться и отправить ссылку на подарок.'}</p>
        <button type="button" className="ui-button ui-button--outline mt-3"
          onClick={() => { setFailed(false); setRevision(n => n + 1); }}>Повторить</button>
      </div> : <>
        {image ? <img className="certificate-image" aria-busy={!ready} src={image.url} width="1200" height="1800"
          alt={`Новогодний сертификат «Азбука Я» на ${daysLabel(days)} Premium${link ? ' с QR-кодом' : ', образец'}`} />
          : <p role="status">Готовим сертификат…</p>}
        {link ? <>
          <div className="grid grid-cols-2 gap-3">
            <label className="font-semibold">Для
              <input className="ui-input mt-1" maxLength={20} autoComplete="off" placeholder="Кому" value={to}
                onChange={event => setTo(event.target.value)} />
            </label>
            <label className="font-semibold">От
              <input className="ui-input mt-1" maxLength={20} autoComplete="off" placeholder="От кого" value={from}
                onChange={event => setFrom(event.target.value)} />
            </label>
          </div>
          {image && <>
            {currentUser()?.id > 0 && <TelegramCertificate key={image.url} giftId={giftId} image={image} disabled={!ready} />}
            {ready ? <a className="ui-button ui-button--outline" download={image.file.name} href={image.url}>
              <Download size={18} /> Скачать сертификат
            </a> : <button type="button" className="ui-button ui-button--primary" disabled>Обновляем подпись…</button>}
            {navigator.share && navigator.canShare?.(payload) && <button type="button"
              className="ui-button ui-button--outline" disabled={!ready} onClick={share}>
              <Send size={18} /> Поделиться со ссылкой
            </button>}
          </>}
          {shareError && <p role="alert">Не удалось поделиться. Можно отправить ссылку из истории подарков.</p>}
          <p className="ui-secondary">PNG для печати 10 × 15 см. Если скачивание недоступно, зажми картинку для сохранения.</p>
        </> : <>
          <p className="ui-secondary">После оплаты сможешь подписать сертификат и отправить его вместе со ссылкой на активацию.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={close}>Вернуться к выбору срока</button>
        </>}
      </>}
    </div>
  </Page>;
}
