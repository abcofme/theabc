import { certificateShare } from './certificateDesigns.js';

function richCertificate(file, text, link) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const photo = document.createElement('img');
      photo.src = reader.result;
      photo.alt = 'Подарочный сертификат «Азбука Я»';
      photo.width = 400;
      photo.height = 600;
      const greeting = document.createElement('p');
      greeting.textContent = text.slice(0, -link.length).trim();
      const action = document.createElement('a');
      action.href = link;
      action.textContent = 'Открыть подарок';
      resolve(new Blob([photo.outerHTML, greeting.outerHTML, action.outerHTML], { type: 'text/html' }));
    };
    reader.readAsDataURL(file);
  });
}

export async function copyCertificate({ file, link, days }) {
  const { text } = certificateShare(file, days, link);
  if (navigator.clipboard?.write && window.ClipboardItem) {
    try {
      // Одно содержимое в трёх форматах. Для WebKit write вызывается сразу
      // при нажатии, пока FileReader готовит встроенную в HTML картинку.
      const item = new ClipboardItem({
        'text/html': richCertificate(file, text, link),
        'image/png': file,
        'text/plain': new Blob([text], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return 'all';
    } catch { /* В некоторых мессенджерах WebView даёт записать только текст. */ }
  }
  await navigator.clipboard.writeText(text);
  return 'text';
}
