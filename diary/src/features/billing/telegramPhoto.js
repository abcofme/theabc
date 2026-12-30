// Сохраняем исходный PNG для печати. Для Telegram сжимаем готовую картинку
// без изменения размера и полей QR-кода, укладываясь в общий лимит API.
export async function telegramPhoto(url) {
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
