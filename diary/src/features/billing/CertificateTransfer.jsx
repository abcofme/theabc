import { useState } from 'react';
import { Copy, Download } from '../../components/ClayIcon';
import { api } from '../../utils/api';
import { isIOS, isTelegram } from '../../utils/platform';
import { certificateShare, copyGiftLink } from './certificateDesigns';
import { copyCertificate } from './certificateClipboard';
import { telegramPhoto } from './telegramPhoto';

const webApp = window.Telegram.WebApp;

async function saveImage(image, path, usePhotos) {
  if (usePhotos) {
    try {
      // Только изображение, чтобы iOS предложила сохранение в «Фото».
      await navigator.share({ files: [image.file] });
      return '';
    } catch (error) {
      if (error.name === 'AbortError') return 'Сохранение отменено.';
    }
  }
  if (!isTelegram) {
    const anchor = document.createElement('a');
    anchor.download = image.file.name;
    anchor.href = image.url;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    return 'Проверь загрузки браузера.';
  }
  // Нативный загрузчик Telegram не открывает локальные blob: URL.
  const body = await telegramPhoto(image.url);
  const params = await api(path, { method: 'POST', body });
  if (webApp.downloadFile && webApp.isVersionAtLeast?.('8.0')) {
    try {
      const started = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('timeout')), 60000);
        webApp.downloadFile(params, accepted => {
          clearTimeout(timeout);
          resolve(accepted);
        });
      });
      return started ? 'Загрузка началась.' : 'Загрузка не началась. Можно сохранить картинку долгим нажатием.';
    } catch { /* Устаревший клиент может не поддерживать нативное окно. */ }
  }
  webApp.openLink(params.url);
  return 'Подтверди загрузку в браузере.';
}

export default function CertificateTransfer({ image, giftId, admin = false }) {
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [manual, setManual] = useState('');
  const [offerText, setOfferText] = useState(false);
  const usePhotos = isIOS && navigator.share && navigator.canShare?.({ files: [image.file] });
  const path = `/api/${admin ? 'admin/' : ''}gifts/${giftId}/download`;

  async function copy(textOnly = false) {
    setBusy('copy');
    setManual('');
    setNotice('');
    setOfferText(false);
    const { text } = certificateShare(image.file, image.days, image.link);
    try {
      if (textOnly) {
        await navigator.clipboard.writeText(text);
        setNotice('Текст со ссылкой скопирован.');
      } else if (await copyCertificate(image) === 'all') {
        setNotice('Готово. Вставь подарок в чат. Если вставилась только картинка, добавь подпись отдельно.');
        setOfferText(true);
      } else {
        setNotice('Скопированы текст и ссылка. Здесь нельзя скопировать картинку, её можно сохранить отдельно.');
      }
    } catch {
      setNotice('Буфер обмена недоступен. Скопируй текст из поля ниже.');
      setManual(text);
    } finally { setBusy(''); }
  }

  async function save() {
    setBusy('save');
    setNotice('');
    setManual('');
    setOfferText(false);
    // Оба действия запускаем в рамках одного нажатия. Отказ одного не мешает другому.
    const [copy, download] = await Promise.allSettled([
      copyGiftLink(image.link), saveImage(image, path, usePhotos),
    ]);
    const linkCopied = copy.status === 'fulfilled';
    if (!linkCopied) setManual(image.link);
    const result = download.status === 'fulfilled' ? download.value
      : download.reason?.status ? download.reason.message : 'Не удалось сохранить файл. Зажми картинку для сохранения.';
    setNotice([linkCopied ? 'Ссылка скопирована.' : 'Скопируй ссылку из поля ниже.', result].join(' '));
    setBusy('');
  }

  return <section className="flex flex-col gap-2" aria-label="Сохранение сертификата">
    <button type="button" className="ui-button ui-button--primary" disabled={!!busy} onClick={() => copy()}>
      <Copy size={18} /> {busy === 'copy' ? 'Копируем…' : 'Скопировать всё'}
    </button>
    <p className="ui-secondary" role="status">{notice || 'Сертификат, поздравление и ссылка на активацию для вставки в другой чат.'}</p>
    {offerText && <button type="button" className="ui-button ui-button--quiet" onClick={() => copy(true)}>
      Скопировать текст со ссылкой
    </button>}
    {manual && <textarea className="ui-input" aria-label="Для ручного копирования" readOnly rows={manual === image.link ? 2 : 5}
      value={manual} onFocus={event => event.target.select()} />}
    <button type="button" className="ui-button ui-button--outline" disabled={!!busy} onClick={save}>
      <Download size={18} /> {busy === 'save' ? 'Сохраняем…' : 'Сохранить и скопировать ссылку'}
    </button>
    {usePhotos && <p className="ui-secondary">Для галереи выбери «Сохранить изображение» в меню iPhone.</p>}
  </section>;
}
