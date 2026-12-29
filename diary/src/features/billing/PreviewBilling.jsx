import { useState } from 'react';
import { BalanceLeaf, Check, ChevronRight, PenLine, Sparkles } from '../../components/ClayIcon';
import ClayText from '../../components/ClayText';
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
import './preview-billing.css';

const money = amount => amount.toLocaleString('ru-RU') + ' ₽';
const date = value => new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const messages = [
  'С Новым годом! Пусть среди всех зимних хлопот у тебя каждый день будет время на себя.',
  'Я рядом. А когда захочется побыть наедине с собой, пусть этот дневник тебя выслушает.',
  'Пусть в твоих записях будет много маленьких радостей, к которым захочется вернуться.',
];
const personal = [
  'Сравни, когда ты выбираешь по своему желанию, а когда стараешься соответствовать ожиданиям.',
  'Посмотри, после каких разговоров вы с близкими лучше понимаете друг друга.',
  'Узнай, что помогает тебе отдохнуть после трудного дня и какие дела чаще забирают силы.',
  'Сравни задачи, которые увлекают тебя, с теми, после которых хочется сделать паузу.',
];

function Benefit({ gift }) {
  // Содержание личного маршрута никогда не попадает в открытку.
  const path = gift ? {} : readJourney();
  const i = themes.findIndex(t => path.topic === t.name || t.ids.includes(path.testId));
  return <section className="preview-lead">
    {gift ? <img src={parcel} alt="" draggable="false" /> : <picture>
      <source media="(prefers-reduced-motion: no-preference)" srcSet={motion} />
      <img src={happy} alt="" draggable="false" />
    </picture>}
    <div>
      <ClayText as="h3" text={gift ? 'Подари время на себя' : 'Premium для тебя'} />
      <p>{gift ? 'Перед Новым годом столько забот! Подари близкому пару тихих минут в день, чтобы выговориться и заметить, что радует.'
        : personal[i] ?? 'Рассказывай о своём дне. В отчётах увидишь, что тебя радует и после чего хочется отдохнуть.'}</p>
    </div>
  </section>;
}

function Periods({ plan, select }) {
  return <fieldset className="preview-periods">
    <legend>На какой срок?</legend>
    <div>{plans.map(option => <button key={option.months} type="button" aria-pressed={option === plan}
      className="clay-raised-sm" onClick={() => select(option)}>
      <span>{option.title}{option === plan && <Check size={16} />}</span>
      <strong>{money(option.price)}</strong>
      <small>{option.months === 1 ? 'за месяц' : money(option.price / option.months) + ' в месяц'}</small>
    </button>)}</div>
    <p className="ui-secondary" role="status">{savings(plan) > 0
      ? 'За весь срок на ' + money(savings(plan)) + ' дешевле, чем по месяцам.'
      : 'Месяц с дневником за ' + money(plan.price) + '. Разовый платёж.'}</p>
  </fieldset>;
}

function Card({ message, plan, accepted }) {
  return <article className="preview-postcard">
    <img src={parcel} alt="" draggable="false" width="118" height="118" />
    <h3>{accepted ? 'Подарок открыт!' : 'Тебе подарок!'}</h3>
    <p>{message}</p>
    <strong>Азбука Я · Premium · {plan.title}</strong>
    <small>Диктуй записи, обсуждай их с дневником и возвращайся к важным событиям в отчётах.</small>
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
      {['gifts', 'premium', 'history'].includes(screen) && <div className="ui-segmented" role="group" aria-label="Подписка и подарки">
        {[['premium', 'Себе'], ['gifts', 'Подарить'], ['history', 'Открытки']].map(([key, text]) =>
          <button type="button" key={key} aria-pressed={screen === key} onClick={() => open(key)}>{text}</button>)}
      </div>}
      <p className="preview-notice">Макет · без списаний и отправки</p>
      {!persisted && <p role="alert" className="ui-secondary">На устройстве не удалось сохранить изменения. Они видны до закрытия страницы.</p>}

      {(screen === 'premium' || gift) && <>
        <Benefit gift={gift} />
        {!gift && (access ? <section className="ui-card preview-trial">
          <h3><Sparkles size={20} /> {accessTitle}</h3>
          <p>До {date(access.until)}. Продления и списаний не будет.</p>
        </section> : !data.tried && <section className="ui-card preview-trial">
          <h3><Sparkles size={20} /> Три недели с дневником</h3>
          <p>Сначала собери записи, потом попробуй шаг из ответа. На третьей неделе сравни, что изменилось.</p>
          <button type="button" className="ui-button ui-button--primary" onClick={() => activate('trial')}>Попробовать {trialDays} день бесплатно</button>
          <small>Без карты и автопродления. Только в макете.</small>
        </section>)}
        <section className="ui-card preview-select">
          <p>В Premium входят диктовка, ответы дневника с заданиями, пять отчётов, портрет личности и карточки для двоих.</p>
          <Periods plan={plan} select={setPlan} />
          <button type="button" className="ui-button ui-button--primary" onClick={() => open(gift ? 'write' : 'confirm')}>
            {gift ? <><PenLine size={17} /> Создать открытку</> : 'Выбрать срок'} · {price}
          </button>
        </section>
        {!gift && profile && <details className="ui-card preview-wallet">
          <summary><BalanceLeaf size={18} /> Баланс · {formatLeaves(profile.balance)}</summary>
          <p>Этот профиль {isPremium ? 'уже с Premium' : 'использует листики'}. Пробный период и подарки в макете не меняют баланс или доступ на стенде.</p>
          {Object.entries({ diary_answer: 'Ответ дневника', report: 'Отчёт', portrait: 'Портрет', compatibility: 'Совместимость' }).map(([k, label]) =>
            <div key={k}><span>{label}</span><b>{formatLeaves(profile.prices[k])}</b></div>)}
        </details>}
      </>}

      {screen === 'write' && <section className="ui-card preview-write">
        <h3>Premium · {plan.title} · {price}</h3>
        <p>Выбери пожелание или напиши своё.</p>
        <div className="ui-segmented" role="group" aria-label="Повод">
          {['Новый год', 'Поддержка', 'Радость'].map((name, i) => <button key={name}
            type="button" aria-pressed={message === messages[i]} onClick={() => setMessage(messages[i])}>{name}</button>)}
        </div>
        <label>Твоё пожелание
          <textarea className="ui-input" value={message} onChange={e => setMessage(e.target.value)}
            maxLength={250} rows={5} placeholder="Пара слов от себя…" />
        </label>
        <small>{message.length} из 250 · Только на этом устройстве</small>
        <button type="button" disabled={!message.trim()} className="ui-button ui-button--primary" onClick={() => open('preview')}>Как увидит друг <ChevronRight size={16} /></button>
      </section>}

      {screen === 'preview' && <>
        <Card message={message.trim()} plan={plan} />
        <p className="ui-secondary">Видно только тебе. Сохрани открытку, чтобы примерить подарок от лица друга.</p>
        <button type="button" className="ui-button ui-button--primary" onClick={save}>Сохранить в «Открытки»</button>
        <button type="button" className="ui-button ui-button--secondary" onClick={back}>Изменить пожелание</button>
      </>}
      {screen === 'receive' && card && <>
        <Card message={card.message} plan={plans.find(p => p.months === card.months)} accepted={card.accepted} />
        {card.accepted ? <p role="status" className="ui-secondary">Подарок принят в макете {date(card.accepted)}. Срок до {date(card.until)}. Профиль на стенде не изменился.</p>
          : <>
            <p className="ui-secondary">Так выглядит подарок у друга. {access ? 'Срок добавится к текущему периоду.' : 'Срок начнётся после принятия подарка.'}</p>
            <button type="button" className="ui-button ui-button--primary" onClick={() => apply({ kind: 'gift', id: card.id })}>Принять в макете</button>
          </>}
        <button type="button" className="ui-button ui-button--secondary" onClick={back}>К открыткам</button>
        <button type="button" className="ui-button ui-button--quiet" onClick={() => { apply({ kind: 'delete', id: card.id }); back(); }}>Удалить открытку</button>
      </>}
      {screen === 'history' && <>
        {data.cards.length ? <>
          <p className="ui-secondary">Последние 25 открыток на этом устройстве.</p>
          {data.cards.map(item => <button type="button" key={item.id} className="ui-card preview-row"
            onClick={() => { setSelected(item.id); open('receive'); }}>
            <img src={parcel} width="46" height="46" alt="" />
            <span><b>{plans.find(p => p.months === item.months).title} · {item.accepted ? 'Открыта' : 'Готова'}</b>
              <span>{item.message}</span><small>{date(item.id)}</small></span><ChevronRight size={16} />
          </button>)}
        </> : <p className="ui-secondary">Здесь появятся твои открытки. Их можно открыть и принять в роли друга.</p>}
        <button type="button" className="ui-button ui-button--secondary" onClick={() => open('gifts')}>Новая открытка</button>
      </>}
      {screen === 'confirm' && <section className="ui-card preview-trial">
        <h3>Premium · {plan.title} · {price}</h3>
        <p>{access ? 'Выбранный срок добавится к доступу в макете.' : 'Срок начнётся после подтверждения.'} Этот пример не изменит профиль или баланс. Оплаты и автопродления нет.</p>
        <button type="button" className="ui-button ui-button--primary" onClick={() => activate('plan')}>Подключить в макете</button>
        <button type="button" className="ui-button ui-button--quiet" onClick={back}>Изменить срок</button>
      </section>}
      {screen === 'complete' && access && <section className="ui-card preview-trial">
        <h3><Check size={22} /> {accessTitle} до {date(access.until)}</h3>
        <p>Срок показан для примера. На стенде остаются прежние условия доступа. Деньги и листики не списываются.</p>
        <button type="button" className="ui-button ui-button--primary" onClick={onBack}>Готово</button>
      </section>}
      {screen === 'premium' && (data.tried || data.access || data.cards.length > 0) && (reset ? <section className="ui-card preview-trial">
        <p>Очистить открытки и начать пробный период заново? Очистка затронет только этот макет на устройстве.</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={() => { apply({ kind: 'reset' }); setReset(false); }}>Очистить макет</button>
        <button type="button" className="ui-button ui-button--quiet" onClick={() => setReset(false)}>Отмена</button>
      </section> : <button type="button" className="ui-button ui-button--quiet" onClick={() => setReset(true)}>Сбросить пробу и открытки</button>)}
    </div>
  </Page>;
}
