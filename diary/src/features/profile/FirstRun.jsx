import { useLayoutEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal';
import { useAppNav } from '../../navigation/appNav';
import { api } from '../../utils/api';
import { firstRunId } from '../../utils/platform';
import { beginFirstRun, exitFirstRun } from '../auth/firstRun';
import ProfileTile from './ProfileTile';
import welcome from '../../assets/intro/diary-welcome.webp';
import wink from '../../assets/intro/diary-wink.webp';

export default function FirstRun() {
  const { navigate } = useAppNav();
  const [open, setOpen] = useState(() => new URLSearchParams(location.search).get('demo') === 'first');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  useLayoutEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get('demo') !== 'first') return;
    url.searchParams.delete('demo');
    history.replaceState(history.state, '', url);
  }, []);

  const start = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await beginFirstRun(api);
      location.replace('/test/');
    } catch (e) {
      pending.current = false;
      setBusy(false);
      setError(e.status === 429 ? e.message : 'Не удалось начать. Проверь интернет и разреши хранение данных в браузере.');
    }
  };
  const close = () => {
    if (pending.current) return;
    setOpen(false);
    setError('');
  };

  return <>
    <ProfileTile title="Путь новичка" art={{image:welcome}} onClick={() => setOpen(true)}
      caption={firstRunId ? 'Вернуться в свой профиль или начать заново' : 'Пройти обучение с чистого листа'} />
    {open && <Modal title="Путь новичка" onClose={close}>
      <div className="ui-stack text-center">
        <img className="mx-auto" width="104" height="104" src={firstRunId ? welcome : wink} alt="" />
        {firstRunId ? <>
          <p>Ты во временном профиле. После выхода или перезапуска вернуться к этим записям не получится.</p>
          <button type="button" className="ui-button ui-button--primary" disabled={busy}
            onClick={exitFirstRun}>Вернуться в свой профиль</button>
        </> : <>
          <p>В пустом дневнике ты выберешь тему, запишешь мысль и наметишь шаг. Твои записи, тесты и листики останутся в твоём профиле.</p>
          <p className="ui-secondary">Для возврата нажми «Новичок» → «Путь новичка».</p>
        </>}
        {error && <p role="alert">{error}</p>}
        <button type="button" className={firstRunId ? 'ui-button ui-button--secondary' : 'ui-button ui-button--primary'}
          disabled={busy} onClick={start}>
          {busy ? 'Открываем…' : firstRunId ? 'Начать заново' : 'Начать с нуля'}
        </button>
        <button type="button" className="ui-button ui-button--quiet" disabled={busy}
          onClick={() => { close(); navigate({ tab:'diary', showTour:true }); }}>Подсказки в моём дневнике</button>
      </div>
    </Modal>}
  </>;
}
