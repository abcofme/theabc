import { useEffect, useState } from 'react';
import ClayText from '../../components/ClayText';
import Page from '../../components/Page';
import Spinner from '../../components/Spinner';
import { useProfile } from '../../context/profile';
import { api } from '../../utils/api';
import { certificateDesigns } from './certificateDesigns';
import { daysLabel } from '../diary/utils';
import giftArt from '../../assets/bonuses/friend_invited.webp';

export default function ReceiveGift({ onBack }) {
  const { profile, refreshProfile } = useProfile();
  const [gift, setGift] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    api('/api/gifts/preview').then(data => { if (active) setGift(data); })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [revision]);

  const claim = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await api('/api/gifts/claim', { method: 'POST' });
      await refreshProfile();
      setGift(result);
      window.Telegram.WebApp.HapticFeedback?.notificationOccurred('success');
    } catch (err) { setError(err); }
    finally { setBusy(false); }
  };

  const scene = certificateDesigns[gift?.days]?.scene;
  const timing = profile.access_expires_at ? 'Дни добавятся к твоему Premium.'
    : profile.free_access ? 'Подарочные дни добавятся к бесплатному периоду.'
      : 'Срок начнётся, когда ты примешь подарок.';

  return <Page title="Подарок Premium" onBack={onBack}>
    <section className="ui-card billing-premium flex flex-col items-center text-center gap-4">
      {scene ? <img src={scene} alt="" width="112" height="112" className="size-28 rounded-3xl object-cover object-right" />
        : <img src={giftArt} alt="" width="88" height="88" />}
      {error ? <>
        <p role="alert">{[403, 404, 409].includes(error.status) ? error.message : 'Не удалось проверить подарок. Попробуй ещё раз.'}</p>
        {(!error.status || error.status >= 500) && <button type="button" className="ui-button ui-button--primary"
          onClick={() => { setError(null); setGift(null); setRevision(n => n + 1); }}>Повторить</button>}
      </> : !gift ? <Spinner /> : gift.claimed ? <>
        <h3 className="text-xl font-semibold" role="status"><ClayText text="Подарок принят" /></h3>
        <p>К твоему Premium добавлено {daysLabel(gift.days)}.</p>
        {profile.access_expires_at && <p className="ui-secondary">Доступ до {new Date(profile.access_expires_at).toLocaleDateString('ru-RU', { dateStyle: 'long' })}</p>}
      </> : <>
        <h3 className="text-xl font-semibold text-balance"><ClayText text={`Тебе дарят Premium на ${daysLabel(gift.days)}`} /></h3>
        <p>Ответы дневника, отчёты, портрет личности и совместимость без ограничений.</p>
        <p className="ui-secondary">{timing} Оплата не нужна. Настройки автопродления не изменятся.</p>
        <button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={claim}>
          {busy ? 'Принимаем…' : 'Принять подарок'}
        </button>
      </>}
      <button type="button" className={`ui-button ${gift?.claimed ? 'ui-button--primary' : 'ui-button--outline'}`} disabled={busy} onClick={onBack}>
        {gift?.claimed || error ? 'Открыть «Азбуку Я»' : 'Позже'}
      </button>
    </section>
  </Page>;
}
