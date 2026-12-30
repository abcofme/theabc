import { useEffect, useState } from 'react';
import { ChevronRight, Download, Send } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { daysLabel } from '../diary/utils';
import { certificateFor } from './certificateDesigns';
import './gift-certificate.css';

export default function GiftCertificate({ previewDays, gift }) {
  const [open, setOpen] = useState(false);
  const design = certificateFor({ previewDays, gift });
  if (!design) return null;

  return <>
    <button type="button" className="certificate-entry" onClick={() => setOpen(true)}>
      <img src={design.scene} width="64" height="64" alt="" />
      <span className="flex-1">
        <b className="block text-balance">Сертификат {design.term}</b>
        <span className="ui-secondary">{gift ? 'Подписать и скачать' : 'Посмотреть образец'}</span>
      </span>
      <ChevronRight size={18} />
    </button>
    {open && <CertificatePage days={design.days} link={design.link} close={() => setOpen(false)} />}
  </>;
}

function CertificatePage({ days, link, close }) {
  const [to, setTo] = useState('');
  const [from, setFrom] = useState('');
  const [image, setImage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [shareError, setShareError] = useState(false);

  useEffect(() => {
    let active = true;
    // Подписи и QR не отправляем на сервер и не сохраняем в хранилище браузера.
    const timer = setTimeout(async () => {
      try {
        const { drawCertificate } = await import('./drawCertificate');
        if (!active) return;
        const blob = await drawCertificate({ days, link, to, from });
        if (!active) return;
        const file = new File([blob], `azbuka-premium-${days}.png`, { type: blob.type });
        const url = URL.createObjectURL(file);
        setImage({ file, url, to, from, link, days });
      } catch {
        if (active) setFailed(true);
      }
    }, to || from ? 180 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [days, link, to, from, revision]);

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url);
  }, [image]);

  const ready = image && image.to === to && image.from === from && image.link === link && image.days === days;
  const share = async () => {
    setShareError(false);
    try { await navigator.share({ files: [image.file] }); }
    catch (error) { if (error.name !== 'AbortError') setShareError(true); }
  };
  return <Page title={link ? 'Твой сертификат' : 'Образец сертификата'} onBack={close}>
    <div className="certificate-page">
      {failed ? <div className="ui-card" role="alert">
        <p>Не удалось создать сертификат. {link && 'Можно вернуться и отправить ссылку на подарок.'}</p>
        <button type="button" className="ui-button ui-button--outline mt-3"
          onClick={() => { setFailed(false); setRevision(n => n + 1); }}>Повторить</button>
      </div> : <>
        {image ? <img className="certificate-image" src={image.url} width="1200" height="1800"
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
          <p className="ui-secondary">Можно оставить поля пустыми и подписать от руки. Отправляй сертификат только получателю.</p>
          {image && <>
            {ready ? <a className="ui-button ui-button--primary" download={image.file.name} href={image.url}>
              <Download size={18} /> Скачать сертификат
            </a> : <button type="button" className="ui-button ui-button--primary" disabled>Обновляем подпись…</button>}
            {navigator.share && navigator.canShare?.({ files: [image.file] }) && <button type="button"
              className="ui-button ui-button--outline" disabled={!ready} onClick={share}>
              <Send size={18} /> Поделиться картинкой
            </button>}
          </>}
          {shareError && <p role="alert">Не удалось поделиться. Скачай картинку и отправь её лично.</p>}
          <p className="ui-secondary">PNG для печати 10 × 15 см. Если скачивание недоступно, зажми картинку для сохранения.</p>
        </> : <>
          <p className="ui-secondary">После оплаты сможешь подписать и скачать сертификат с одноразовым QR-кодом.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={close}>Вернуться к выбору срока</button>
        </>}
      </>}
    </div>
  </Page>;
}
