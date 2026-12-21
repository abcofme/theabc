import Modal from '../../components/Modal';
import { FromBrowser } from './InstallPage';

// Окно при первом входе с телефона в браузере (когда показывать — offerTiming.js)
export default function InstallOffer({ onClose }) {
  return (
    <Modal
      title="Установи «Азбуку Я» на телефон"
      onClose={onClose}
      footer={<button type="button" onClick={onClose} className="ui-button ui-button--quiet">Не сейчас</button>}
    >
      <p className="ui-secondary mb-4">«Азбука Я» будет открываться с главного экрана в одно касание. Установить приложение позже можно в настройках на вкладке «Я».</p>
      <FromBrowser card={false} />
    </Modal>
  );
}
