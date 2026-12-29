import { useState } from 'react';
import { Check, ChevronRight, PenLine } from 'lucide-react';
import { BalanceLeaf } from '../../components/ClayIcon';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { currentUser } from '../../utils/platform';
import { formatLeaves } from '../diary/utils';
import { themes } from '../diary/picker';
import { readJourney } from '../path/journey';
import { plans, previewChange, readPreview, savings, storePreview, trialDays } from './previewPlans';
import parcel from './new-year-parcel.webp';
import happy from '../../assets/intro/diary-joy.webp';
import motion from '../../assets/intro/diary-joy-motion.webp';
import star from '../../assets/ember/star.webp';
import './preview-billing.css';

const money = amount => amount.toLocaleString('ru-RU') + ' ₽';
const date = value => new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const messages = [
  'С Новым годом! Пусть среди всех зимних хлопот у тебя каждый день будет время на себя.',
  'Я рядом. А когда захочется побыть наедине с собой, пусть этот дневник тебя выслушает.',
  'Пусть в твоих записях будет много маленьких радостей, к которым захочется вернуться.',
];
const byTopic = [
  'Заметь, когда ты слушаешь себя и когда подстраиваешься под других.',
  'Заметь, после каких разговоров вы лучше понимаете друг друга.',
  'Узнай, что возвращает тебе силы, а что их отнимает.',
  'Сравни, какие задачи тебя увлекают, а какие утомляют.',
];
const byConcern = [
  'Посмотри, что помогает успокоиться после трудного дня.',
  'Сравни вечерние привычки с тем, как ты спишь.',
  'Найди в записях то, что помогает восстановить силы.',
  'Узнай, какие мысли возвращаются и что помогает их отпустить.',
];

function suggestion() {
  const { topic, testId, concern } = readJourney();
  const index = themes.findIndex(t => t.name === topic || t.ids.includes(testId));
  return byTopic[index] ?? byConcern[concern] ?? 'Сравни свои недели и узнай, что чаще приносит радость.';
}

function Benefit({ gift }) {
  // Никакие данные личного маршрута не попадают в открытку.
  return <section className="preview-lead">
    {gift ? <img src={parcel} alt="" draggable="false" /> : <picture>
      <source media="(prefers-reduced-motion: no-preference)" srcSet={motion} />
      <img src={happy} alt="" draggable="false" />
    </picture>}
    <div>
      <h2>{gift ? 'Подари Premium' : 'Мой Premium'}</h2>
      <p>{gift ? 'В новогодней суете подари близкому пару тихих минут для себя.' : suggestion()}</p>
    </div>
  </section>;
}

function Periods({ plan, select }) {
  return <fieldset className="preview-periods">
    <legend>На какой срок?</legend>
    <div>{plans.map(option => <button key={option.months} type="button" aria-pressed={option === plan}
      onClick={() => select(option)}>
      <span>{option.title}{option === plan && <Check size={17} strokeWidth={3} />}</span>
      <strong>{money(option.price)}</strong>
      <small>{option.months === 1 ? 'за месяц' : money(option.price / option.months) + ' в месяц'}</small>
    </button>)}</div>
    {savings(plan) > 0 && <p className="preview-note" role="status">Экономия {money(savings(plan))} за весь срок</p>}
  </fieldset>;
}

function Card({ message, plan, accepted }) {
  return <article className="preview-postcard">
    <img src={parcel} alt="" draggable="false" width="118" height="118" />
    <h3>{accepted ? 'Подарок открыт!' : 'Тебе подарок!'}</h3>
    <p>{message}</p>
    <strong>Азбука Я · Premium · {plan.title}</strong>
    <small>Диктуй мысли и замечай перемены в отчётах.</small>
  </article>;
}

const titles = {
  premium: 'Подписка и баланс', gifts: 'Подарить Premium', history: 'Мои открытки',
  write: 'Подписать открытку', preview: 'Как увидит друг', receive: 'Твой подарок',
  confirm: 'Выбор Premium', complete: 'Мой Premium',
};

export default function PreviewBilling({ onBack, gifts = false }) {
  const userId = currentUser()?.id;
  const { profile, isPremium } = useProfile();
  const [data, setData] = useState(() => readPreview(userId));
  const [persisted, setPersisted] = useState(true);
  const [screen, setScreen] = useState(gifts ? 'gifts' : 'premium');
  const [plan, setPlan] = useState(plans[0]);
  const [message, setMessage] = useState(messages[0]);
  const [selected, setSelected] = useState(null);
  const [reset, setReset] = useState(false);
  const { access } = data;
  const card = data.cards.find(item => item.id === selected);
  const apply = action => {
    const next = previewChange(data, action);
    setData(next);
    setPersisted(storePreview(userId, next));
    return next;
  };
  const open = name => { setReset(false); setScreen(name); };
  const back = () => {
    const previous = { write: 'gifts', preview: 'write', receive: 'history', confirm: 'premium', complete: 'premium' }[screen];
    if (previous) open(previous);
    else onBack();
  };
  const gift = screen === 'gifts';
  const save = () => {
    const next = apply({ kind: 'compose', plan, message });
    setSelected(next.cards[0].id);
    setMessage(messages[0]);
    open('receive');
  };
  const activate = kind => {
    apply({ kind, plan });
    open('complete');
  };
  const accessTitle = access?.kind === 'trial' ? 'Пробный период' : 'Premium в макете';
  const price = money(plan.price);
  return <Page key={screen} title={titles[screen]} onBack={back}>
    <div className="preview-billing">
      {['premium', 'gifts', 'history'].includes(screen)
        ? <div className="preview-tabs" role="group" aria-label="Подписка и подарки">
          {[['premium', 'Себе'], ['gifts', 'Подарить'], ['history', 'Открытки']].map(([key, text]) =>
            <button type="button" key={key} aria-pressed={screen === key} onClick={() => open(key)}>{text}</button>)}
        </div>
        : <h2>{titles[screen]}</h2>}
      <p className="preview-note">Демо · без списаний и отправки</p>
      {!persisted && <p role="alert">Изменения видны только до закрытия страницы.</p>}

      {(screen === 'premium' || gift) && <>
        <Benefit gift={gift} />
        {!gift && (access ? <section className="preview-panel">
          <h3>{accessTitle} до {date(access.until)}</h3>
          <p>Без автопродления. Доступ на полигоне прежний.</p>
        </section> : !data.tried && <section className="preview-trial">
          <button type="button" className="preview-key" onClick={() => activate('trial')}>
            <img src={star} width="36" height="36" alt="" />Попробовать на {trialDays} день
          </button>
          <p className="preview-note">Бесплатно, без карты и автопродления</p>
        </section>)}
        <Periods plan={plan} select={setPlan} />
        <button type="button" className="preview-key preview-mint" onClick={() => open(gift ? 'write' : 'confirm')}>
          {gift ? <><PenLine size={18} /> Создать открытку</> : 'Выбрать срок'} · {price}
        </button>
        <details className="preview-wallet">
          <summary>Что входит в Premium</summary>
          <p>Диктовка, ответы дневника с заданиями, пять отчётов, портрет личности и карточки для двоих.</p>
        </details>
        {!gift && profile && <details className="preview-wallet">
          <summary><BalanceLeaf size={18} /> Баланс · {formatLeaves(profile.balance)}</summary>
          <p>Сейчас {isPremium ? 'есть Premium' : 'доступны листики'}. Проба и подарки в демо не меняют баланс или доступ.</p>
          {Object.entries({ diary_answer: 'Ответ дневника', report: 'Отчёт', portrait: 'Портрет', compatibility: 'Совместимость' }).map(([k, label]) =>
            <div key={k}><span>{label}</span><b>{formatLeaves(profile.prices[k])}</b></div>)}
        </details>}
      </>}

      {screen === 'write' && <section className="preview-write">
        <img src={parcel} alt="" width="90" height="90" />
        <h3>Premium · {plan.title} · {price}</h3>
        <div className="preview-tabs" role="group" aria-label="Повод">
          {['Новый год', 'Поддержка', 'Радость'].map((name, i) => <button key={name}
            type="button" aria-pressed={message === messages[i]} onClick={() => setMessage(messages[i])}>{name}</button>)}
        </div>
        <label>Твоё пожелание
          <textarea value={message} onChange={e => setMessage(e.target.value)}
            maxLength={250} rows={5} placeholder="Пара слов от себя…" />
        </label>
        <small>{message.length} из 250 · Только на этом устройстве</small>
        <button type="button" disabled={!message.trim()} className="preview-key" onClick={() => open('preview')}>Как увидит друг <ChevronRight size={18} /></button>
      </section>}

      {screen === 'preview' && <>
        <Card message={message.trim()} plan={plan} />
        <p>Сохрани и открой подарок от лица друга.</p>
        <button type="button" className="preview-key" onClick={save}>Сохранить в «Открытки»</button>
        <button type="button" className="preview-key preview-white" onClick={back}>Изменить пожелание</button>
      </>}
      {screen === 'receive' && card && <>
        <Card message={card.message} plan={plans.find(p => p.months === card.months)} accepted={card.accepted} />
        {card.accepted ? <p role="status">Подарок принят в демо до {date(card.until)}. Доступ на полигоне прежний.</p>
          : <>
            <p>{access ? 'Срок добавится к текущему периоду.' : 'Срок начнётся после принятия подарка.'}</p>
            <button type="button" className="preview-key" onClick={() => apply({ kind: 'gift', id: card.id })}>Принять в макете</button>
          </>}
        <button type="button" className="preview-key preview-white" onClick={() => open('history')}>К открыткам</button>
        <button type="button" className="preview-link" onClick={() => { apply({ kind: 'delete', id: card.id }); open('history'); }}>Удалить открытку</button>
      </>}
      {screen === 'history' && <>
        {data.cards.length ? <>
          <p>Последние 25 открыток на устройстве</p>
          {data.cards.map(item => <button type="button" key={item.id} className="preview-row"
            onClick={() => { setSelected(item.id); open('receive'); }}>
            <img src={parcel} width="46" height="46" alt="" />
            <span><b>{plans.find(p => p.months === item.months).title} · {item.accepted ? 'Открыта' : 'Готова'}</b>
              <span>{item.message}</span><small>{date(item.id)}</small></span><ChevronRight size={18} />
          </button>)}
        </> : <div className="preview-empty"><img src={parcel} alt="" width="148" height="148" />Здесь будут твои открытки</div>}
        <button type="button" className="preview-key" onClick={() => open('gifts')}>Новая открытка</button>
      </>}
      {screen === 'confirm' && <section className="preview-panel">
        <img src={happy} width="120" height="140" alt="" />
        <h3>Premium · {plan.title} · {price}</h3>
        <p>{access ? 'Срок добавится к текущему периоду.' : 'Срок начнётся после подтверждения.'} Только в демо.</p>
        <button type="button" className="preview-key" onClick={() => activate('plan')}>Подключить в макете</button>
        <button type="button" className="preview-link" onClick={back}>Изменить срок</button>
      </section>}
      {screen === 'complete' && access && <section className="preview-panel">
        <img src={happy} width="120" height="140" alt="" />
        <h3>{accessTitle} до {date(access.until)}</h3>
        <p>Демо не меняет доступ на полигоне. Деньги и листики остались на месте.</p>
        <button type="button" className="preview-key" onClick={onBack}>Готово</button>
      </section>}
      {screen === 'premium' && (data.tried || data.access || data.cards.length > 0) && (reset ? <section className="preview-panel">
        <p>Очистить открытки и перезапустить пробу на этом устройстве?</p>
        <button type="button" className="preview-key" onClick={() => { apply({ kind: 'reset' }); setReset(false); }}>Очистить макет</button>
        <button type="button" className="preview-link" onClick={() => setReset(false)}>Отмена</button>
      </section> : <button type="button" className="preview-link" onClick={() => setReset(true)}>Сбросить пробу и открытки</button>)}
    </div>
  </Page>;
}
