import { useEffect, useRef, useState } from 'react';
import { useBackHandler } from '../../navigation/backStack';
import { useTheme } from '../../context/theme';
import { api } from '../../utils/api';
import { syncTelegramTheme } from '../../utils/theme';
import ClayText from '../../components/ClayText';
import { Send } from '../../components/ClayIcon';
import logo from '../../assets/winter/logo.webp';
import { inviteFriend, treeMode } from './invite';
import './tree-preview.css';

const webApp = window.Telegram.WebApp;
const mode = treeMode(location.search, webApp.initDataUnsafe?.start_param);
const endpoint = '/api/new-year/' + mode;
const resultsNotice = mode === '2027'
  ? 'Итоги подведём 7 января в 19:00 МСК.'
  : 'Итоги подведём 7\u00a0января.';
const toys = {
  cookie: 'Пряник', rabbit: 'Зайчик', mitten: 'Варежка', orange: 'Мандарин', snowman: 'Снеговик',
};

function Letters({ text, gold }) {
  const { theme } = useTheme();
  return <ClayText text={text} inverse={theme === 'light'} className={gold ? 'tree-gold' : ''} />;
}

function Toy({ name }) {
  return <span aria-hidden="true" className="tree-toy" data-toy={name} />;
}

function Tree({ name }) {
  return <div className="tree-scene" role="img" aria-label={'На ёлке — ' + toys[name].toLowerCase()}>
    <div className="tree-fir">
      <span className="tree-hanger" key={name}><Toy name={name} /></span>
    </div>
    <i className="tree-flake" /><i className="tree-star" /><i className="tree-flake" />
    <i className="tree-star" /><i className="tree-flake" /><i className="tree-star" />
    <i className="tree-specks" />
  </div>;
}

function InviteButton({ tree, primary }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [showLink, setShowLink] = useState(false);
  const invite = async () => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    setShowLink(false);
    try {
      const result = await inviteFriend(webApp, tree, () => api(endpoint + '/invitation', { method: 'POST' }));
      if (result === 'sent') setNotice('Приглашение отправлено!');
      if (result === 'cancelled') setShowLink(true);
    } catch { setShowLink(true); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tree.link);
      setNotice('Ссылка скопирована');
    } catch { webApp.showAlert(tree.link); }
  };
  return <>
    <button className={primary ? 'tree-action' : 'tree-link'} onClick={invite} disabled={busy}>
      <Send size={19} /> {busy ? 'Готовим приглашение…' : 'Пригласить друга'}
    </button>
    {showLink && <button className="tree-link" onClick={copy}>Скопировать ссылку</button>}
    {notice && <p role="status">{notice}</p>}
  </>;
}

function Rules({ close, name }) {
  useBackHandler(true, close);
  return <>
    <h1 className="tree-heading"><Letters text="Как участвовать?" /></h1>
    <ul className="tree-rules">
      <li><Toy name={name} /><p>Выбери игрушку и повесь её на ёлку. Участие бесплатное. Приглашённый друг участвует со своей ёлкой.</p></li>
      <li><i className="tree-star" /><p>Игрушку можно менять. У каждого одна заявка и равные шансы.</p></li>
      <li><Toy name="gift" /><p>Год Premium разыграем случайным образом. {resultsNotice}</p></li>
    </ul>
    <button className="tree-action" onClick={close}>Вернуться к ёлке</button>
  </>;
}

export default function TreePreview() {
  const [tree, setTree] = useState(null);
  const [selection, select] = useState('rabbit');
  const [editing, setEditing] = useState(false);
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [revision, retry] = useState(0);
  const scroll = useRef(null);
  const joined = tree?.toy && !editing;
  useBackHandler(editing, () => { select(tree.toy); setEditing(false); setError(''); });
  useEffect(() => {
    syncTelegramTheme(webApp, 'dark', { background: '#192f50', bar: '#192f50' });
    let active = true;
    api(endpoint).then(data => {
      if (!active) return;
      setTree(data);
      select(data.toy || 'rabbit');
    }).catch(() => { if (active) setError('Не удалось загрузить ёлку. Попробуй ещё раз.'); });
    return () => { active = false; };
  }, [revision]);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { toy } = await api(endpoint, { method: 'PUT', body: { toy: selection } });
      setTree({ ...tree, toy });
      setEditing(false);
      webApp.HapticFeedback?.notificationOccurred('success');
    } catch (err) {
      if (err.status === 409) retry(i => i + 1);
      else setError('Не удалось повесить игрушку. Попробуй ещё раз.');
    }
    finally { setBusy(false); }
  };
  const toggleRules = () => {
    setRules(!rules);
    scroll.current.scrollTop = 0;
  };

  return <main className="tree-preview" ref={scroll}>
    <section className="tree-content">
      <header className="tree-brand"><img src={logo} alt="" width="34" height="34" />Новогодний розыгрыш</header>
      {rules ? <Rules close={toggleRules} name={selection} /> : <>
        <h1 className="tree-heading"><Letters text="Premium" gold /> <Letters text="на год" /></h1>
        {tree && <Tree name={selection} />}
        {!tree ? <div className="tree-loading" role="status">
          {error || 'Загружаем ёлку…'}
          {error && <button className="tree-action" onClick={() => { setError(''); retry(revision + 1); }}>Повторить</button>}
        </div> : tree.phase === 'closed' ? <div className="tree-joined" role="status">
          <h2>Приём заявок завершён</h2>
          {tree.winner && <p>Победитель {tree.winner.username && '@' + tree.winner.username} · Telegram ID {tree.winner.id}</p>}
        </div> : tree.phase === 'early' ? <>
          <p>Начало розыгрыша 31 декабря в 22:30 МСК.</p>
          <button className="tree-link" onClick={() => retry(i => i + 1)}>Обновить</button>
        </> : joined ? <>
          <div className="tree-joined" role="status">
            <h2><Letters text="Ты в розыгрыше!" gold /></h2>
            <p>{resultsNotice}</p>
            <p>{toys[selection]} уже на ёлке.</p>
          </div>
          <InviteButton tree={tree} primary />
          <button className="tree-link" onClick={() => setEditing(true)}>Сменить игрушку</button>
        </> : <>
          <h2 id="tree-choice">Выбери игрушку для ёлки</h2>
          <div className="tree-options" role="group" aria-labelledby="tree-choice">
            {Object.entries(toys).map(([name, label]) => <button key={name} aria-label={label}
              disabled={busy} aria-pressed={selection === name} onClick={() => select(name)}>
              <Toy name={name} />
            </button>)}
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="tree-action" onClick={save} disabled={busy}>
            {busy ? 'Вешаем игрушку…' : editing ? 'Сохранить игрушку' : 'Повесить и участвовать'}
          </button>
          <InviteButton tree={tree} />
        </>}
        {tree && tree.phase !== 'closed' && <button className="tree-link tree-more" onClick={toggleRules}>Как пройдёт розыгрыш?</button>}
      </>}
      {mode === 'preview' && <p className="tree-demo">Предпросмотр · Заявка пробная</p>}
    </section>
  </main>;
}
