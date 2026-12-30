import QRCode from 'react-qr-code';
import { Copy, Send } from '../../../components/ClayIcon';
import Modal from '../../../components/Modal';

const WebApp = window.Telegram.WebApp;
const nativeShare = !WebApp.initData && Boolean(navigator.share);

const INVITE_TEXT = 'Давай узнаем нашу совместимость в «Азбуке Я»';

// Приглашение требует подтверждения второго участника.
export default function InviteModal({ link, onClose, title, description, caption, shareText }) {
  const share = async () => {
    if (nativeShare) {
      try { await navigator.share({ text: shareText || INVITE_TEXT, url: link }); }
      catch (error) {
        if (error.name !== 'AbortError') WebApp.showAlert('Не удалось поделиться. Скопируй ссылку.');
      }
      return;
    }
    const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(shareText || INVITE_TEXT)}`;
    WebApp.openTelegramLink(url);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      WebApp.showAlert('Ссылка скопирована');
    } catch {
      WebApp.showAlert(link);
    }
  };

  return (
    <Modal
      title={title || 'Пригласить друга'}
      onClose={onClose}
      footer={
        <>
          {(WebApp.initData || navigator.share) && <button onClick={share} className="ui-button ui-button--primary">
            <Send size={18} /> {nativeShare ? 'Поделиться ссылкой' : 'Отправить в Telegram'}
          </button>}
          <button onClick={copy} className={!WebApp.initData && !navigator.share ? 'ui-button ui-button--primary' : 'ui-button ui-button--outline'}>
            <Copy size={18} /> Скопировать ссылку
          </button>
        </>
      }
    >
      <p className="text-sm text-[var(--ui-secondary)] leading-relaxed mb-4">
        {description || 'Друг откроет ссылку — и вы появитесь друг у друга в друзьях. Совместимость откроется, когда у обоих будет портрет личности.'}
      </p>
      <div className="invite-qr bg-[#F5E6D3] p-4 rounded-2xl w-fit mx-auto">
        <QRCode value={link} size={168} level="M" bgColor="#F5E6D3" fgColor="#3B1819" />
      </div>
      <p className="text-xs text-[var(--ui-muted)] text-center mt-3">
        {caption || 'QR-код — чтобы пригласить, когда вы рядом'}
      </p>
    </Modal>
  );
}
