import ClayText from '../../components/ClayText';
import { SERVICE_DESCRIPTIONS } from '../legal/serviceDescriptions';
import { useCallback, useEffect, useRef, useState, useId } from 'react';
import { Check, Sparkles, BalanceLeaf, ChevronRight } from '../../components/ClayIcon';
import Page from '../../components/Page';
import Spinner from '../../components/Spinner';
import OfferPage from '../legal/OfferPage';
import { useProfile } from '../../context/profile';
import { api } from '../../utils/api';
import { currentUser, isTelegram } from '../../utils/platform';
import { daysLabel, formatLeaves } from '../diary/utils';
import { DeliveryInformation, ContactInformation } from '../legal/ServiceInformation';
import giftArt from '../../assets/bonuses/friend_invited.webp';
import GiftHistory from './GiftHistory';
import GiftCertificate from './GiftCertificate';
import { readCertificateStyle, saveCertificateStyle } from './certificateDesigns';
import { giftOffers } from './giftPricing';

const WebApp = window.Telegram.WebApp;
const LEAF_PACKS = [50, 100, 200, 300, 500, 1000];
const rubles = value => `${value.toLocaleString('ru-RU')} ₽`;
const FEATURE_PRICES = [['diary_answer', 'Ответ дневника на запись'], ['report', 'Отчет'], ['portrait', 'Портрет личности'], ['compatibility', 'Анализ совместимости']];
const PREMIUM_BENEFITS = ['Ответы дневника на каждую запись', 'Отчеты о повторяющихся событиях, реакциях, энергии и компетентности', 'Портрет личности и его обновления', 'Анализ совместимости с друзьями'];
// После перехода в ЮKassa ждем подтверждения: так баланс и Premium обновятся, даже если вебхук задержится
const PAYMENT_POLL_INTERVAL = 3000;
const PAYMENT_POLL_TIMEOUT = 15 * 60 * 1000;
const PAYMENT_STORAGE = isTelegram ? 'localStorage' : 'sessionStorage';
const PAID_TEXT = { topup: 'Баланс пополнен.', premium: 'Premium подключен. Все функции с ИИ доступны без ограничений.' };
const formatDate = iso => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

function readPending(key) {
  try {
    const payment = JSON.parse(window[PAYMENT_STORAGE].getItem(key));
    if (payment?.id && Date.now() - payment.since < PAYMENT_POLL_TIMEOUT) return payment;
  } catch { /* В приватном режиме хранилище может быть недоступно. */ }
  return null;
}

export default function BillingPage({ onBack, gifts = false }) {
  // Бесплатные функции скрывают оплату листиками, но не покупку Premium.
  const { profile, isPremium: premiumOnly, refreshProfile } = useProfile();
  const paidPremium = profile?.access_level === 'Premium';
  const storageKey = `azbuka-payment:${currentUser()?.id}`;
  const [pending, setPending] = useState(() => {
    const saved = readPending(storageKey);
    return profile?.free_access && saved?.kind === 'topup' ? null : saved;
  });
  const activePayment = useRef(pending);
  const restoredPayment = useRef(pending);
  const [showGifts, setShowGifts] = useState(gifts);
  const [giftDays, setGiftDays] = useState(pending?.days);
  const [giftStyle, setGiftStyle] = useState(() => readCertificateStyle(pending?.id));
  const [paidGift, setPaidGift] = useState(null);
  const [selectedMode, setMode] = useState(() => {
    if (pending) return pending.kind === 'premium' ? 'premium' : 'balance';
    const requested = new URLSearchParams(window.location.search).get('billing');
    if (requested === 'balance' || requested === 'premium') return requested;
    return premiumOnly ? 'premium' : 'balance';
  });
  const mode = premiumOnly ? 'premium' : selectedMode;
  const title = premiumOnly ? 'Подписка' : 'Подписка и баланс';
  // В старой сохранённой форме amount означал рубли. Не подставляем их как листики.
  const [quantity, setQuantity] = useState(() => pending?.leaves?.toString() ?? '100');
  const [offerAccepted, setOfferAccepted] = useState(false);
  const [autorenewAccepted, setAutorenewAccepted] = useState(false);
  const [isOfferOpen, setIsOfferOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const requestLock = useRef(false);
  const checkingPayment = useRef(null);
  const id = useId();

  const updatePending = useCallback(payment => {
    const previous = activePayment.current;
    activePayment.current = payment;
    setPending(payment);
    try {
      if (payment) {
        window[PAYMENT_STORAGE].setItem(storageKey, JSON.stringify(payment));
      } else {
        const saved = readPending(storageKey);
        if (!saved || saved.id === previous?.id) window[PAYMENT_STORAGE].removeItem(storageKey);
      }
    } catch { /* Хранилище недоступно. */ }
  }, [storageKey]);

  const checkPending = useCallback(async () => {
    const payment = activePayment.current;
    if (!payment || checkingPayment.current === payment) return;
    checkingPayment.current = payment;
    try {
      if (Date.now() - payment.since >= PAYMENT_POLL_TIMEOUT) {
        updatePending(null);
        return;
      }
      const { status } = await api(`/api/subscription/status/${payment.id}`);
      if (activePayment.current !== payment) return;
      if (status === 'success') {
        updatePending(null);
        if (payment.kind === 'gift') {
          setShowGifts(true);
          setOfferAccepted(false);
          setPaidGift(payment.id);
          WebApp.HapticFeedback?.notificationOccurred('success');
          return;
        }
        await refreshProfile();
        WebApp.HapticFeedback?.notificationOccurred('success');
        WebApp.showAlert(PAID_TEXT[payment.kind]);
      } else if (status === 'canceled') {
        updatePending(null);
        WebApp.showAlert('Платёж отменён.');
      }
    } catch (err) { console.error('Ошибка проверки платежа:', err); }
    finally {
      if (checkingPayment.current === payment) checkingPayment.current = null;
    }
  }, [refreshProfile, updatePending]);

  useEffect(() => {
    if (!pending) return;
    const onVisible = () => { if (document.visibilityState === 'visible') checkPending(); };
    // В браузере не опрашиваем только что созданный заказ перед уходом в ЮKassa.
    // При возврате сразу проверяем заказ из хранилища. В Telegram страница не меняется.
    const initial = isTelegram || pending === restoredPayment.current ? setTimeout(onVisible, 0) : null;
    const interval = setInterval(onVisible, PAYMENT_POLL_INTERVAL);
    document.addEventListener('visibilitychange', onVisible);
    WebApp.onEvent?.('activated', checkPending);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      WebApp.offEvent?.('activated', checkPending);
    };
  }, [pending, checkPending]);

  if (!profile) return <Page title={title} onBack={onBack}><Spinner /></Page>;
  const paymentMethod = profile.autorenew_method_label || 'Сохранённый способ оплаты';
  const cancelSubscription = () => WebApp.showPopup({
    title: 'Отмена подписки',
    message: `Способ оплаты: ${paymentMethod}\n\nАвтопродление отключится, а способ оплаты отвяжется. Доступ к Premium сохранится до конца оплаченного периода.`,
    buttons: [
      { id: 'back', type: 'cancel', text: 'Назад' },
      { id: 'cancel_subscription', type: 'destructive', text: 'Отменить подписку' },
    ],
  }, async action => {
    if (action !== 'cancel_subscription' || requestLock.current) return;
    requestLock.current = true;
    setBusy('cancel');
    try {
      await api('/api/subscription/cancel', { method: 'POST' });
      setAutorenewAccepted(false);
      await refreshProfile();
      WebApp.showAlert('Автопродление отменено.');
    } catch (err) { WebApp.showAlert(err.message || 'Не удалось отменить автопродление'); }
    finally { requestLock.current = false; setBusy(null); }
  });
  const renewalControls = profile.has_active_subscription && <section className="ui-card">
    <h3 className="font-semibold"><ClayText text="Автопродление Premium" /></h3>
    <Row label="Способ оплаты" value={paymentMethod} />
    {profile.autorenew_amount != null && <Row label="Сумма списания" value={`${profile.autorenew_amount} ₽`} />}
    {profile.autorenew_not_before && <Row label="Списание не раньше" value={formatDate(profile.autorenew_not_before)} />}
    <button type="button" onClick={cancelSubscription} disabled={!!busy} className="ui-button ui-button--outline mt-4">
      {busy === 'cancel' ? 'Отмена…' : 'Отменить подписку'}
    </button>
  </section>;

  const { prices, balance, payments_enabled: paymentsEnabled } = profile;
  const premiumDays = profile.premium_period_days ?? 30;
  const purchaseTerms = profile.premium_autorenew && autorenewAccepted ? {
    autorenew: {
      terms_version: profile.premium_autorenew_terms_version,
      amount: prices.premium,
      period_days: premiumDays,
    },
  } : undefined;
  const leaves = Number(quantity);
  const isAmountValid = mode === 'balance' && /^\d+$/.test(quantity) && leaves >= prices.min_topup_leaves && leaves <= prices.max_topup_leaves;
  const amount = isAmountValid ? leaves * prices.rubles_per_leaf : 0;
  const pay = async (kind, path, body, method) => {
    if (!paymentsEnabled || activePayment.current || !offerAccepted || requestLock.current) return;
    requestLock.current = true;
    setBusy(kind);
    try {
      const checkoutId = isTelegram ? crypto.randomUUID?.() : null;
      const query = new URLSearchParams();
      if (checkoutId) query.set('checkout_id', checkoutId);
      if (method) query.set('method', method);
      const params = query.toString();
      const request = api(params ? `${path}?${params}` : path, { method: 'POST', body });
      if (checkoutId) {
        // Telegram принимает команду открытия ссылки только сразу после нажатия.
        try { WebApp.openLink(`${window.location.origin}/checkout.html#id=${checkoutId}`); }
        catch { /* Ссылка ЮKassa появится в блоке ожидающего платежа. */ }
      }
      const { url, payment_id } = await request;
      if (kind === 'gift') saveCertificateStyle(payment_id, giftStyle);
      updatePending({ id: payment_id, kind, since: Date.now(), url, leaves: body?.leaves, days: body?.days });
      if (!isTelegram) window.location.assign(url);
      else if (!checkoutId) WebApp.openLink(url);
    } catch (err) { WebApp.showAlert(err.message || 'Не удалось создать платеж'); }
    finally { requestLock.current = false; setBusy(null); }
  };
  const closeCheckout = () => {
    const payment = activePayment.current;
    if (!payment) return;
    updatePending(null);
    if (payment.kind !== 'gift') setMode(payment.kind === 'topup' ? 'balance' : 'premium');
  };
  const consent = <label className="flex items-start gap-3 ui-secondary my-5 py-1">
    <input type="checkbox" checked={offerAccepted} onChange={event => setOfferAccepted(event.target.checked)} disabled={!!busy} className="ui-checkbox mt-px" />
    <span>Принимаю условия <button type="button" onClick={event => { event.preventDefault(); setIsOfferOpen(true); }} className="underline underline-offset-4 text-[var(--ui-text)]">публичной оферты</button> и правил предоставления услуг</span>
  </label>;
  const pendingNote = paymentsEnabled && pending && <PendingNote
    kind={pending.kind}
    url={pending.url}
    onClose={closeCheckout}
    canChangeAmount={!premiumOnly && pending.kind === 'topup'}
  />;
  if (showGifts) {
    const offers = giftOffers(profile);
    const selected = offers.find(offer => offer.days === giftDays) ?? offers[0];
    const back = () => {
      if (gifts) return onBack();
      setOfferAccepted(false);
      setShowGifts(false);
    };
    return <Page key={paidGift ?? 'gifts'} title="Подарить Premium" onBack={back}>
      <div className="ui-stack">
        {pendingNote}
        <GiftHistory paidGift={paidGift} />
        {paymentsEnabled && selected ? <section className="ui-card billing-premium">
          <div className="flex items-center gap-3 mb-3">
            <img src={giftArt} alt="" width="68" height="68" className="shrink-0" />
            <h3 className="font-semibold text-xl text-balance"><ClayText text="Все функции с ИИ без ограничений" /></h3>
          </div>
          <p className="ui-secondary">После оплаты получишь новогодний сертификат с QR-кодом и ссылку для Telegram. Подарок можно распечатать или отправить лично.</p>
          <fieldset className="my-5" disabled={!!busy || !!pending}>
            <legend className="font-semibold mb-3">На какой срок?</legend>
            <div className="grid grid-cols-2 gap-3">
              {offers.map(offer => {
                const active = selected.days === offer.days;
                return <button key={offer.days} type="button" aria-pressed={active}
                  className={`clay-raised-sm rounded-2xl py-3 px-1 ${active ? 'bg-[var(--ui-text)] text-rose-950' : 'bg-rose-950 text-[var(--ui-text)]'}`}
                  onClick={() => { if (!active) { setGiftDays(offer.days); setOfferAccepted(false); } }}>
                  <span className="flex flex-wrap items-center justify-center gap-x-1.5 font-bold">
                    {daysLabel(offer.days)}
                    {offer.discount > 0 && <span className="rounded-lg bg-current/10 px-1 text-xs">−{offer.discount}%</span>}
                  </span>
                  <span className="mt-1 flex flex-wrap items-baseline justify-center gap-x-1.5 text-sm">
                    {offer.saved > 0 && <s className="whitespace-nowrap text-xs opacity-75">{rubles(offer.fullPrice)}</s>}
                    <span className="whitespace-nowrap font-semibold">{rubles(offer.amount)}</span>
                  </span>
                </button>;
              })}
            </div>
          </fieldset>
          <GiftCertificate previewDays={selected.days} style={giftStyle} onChoose={setGiftStyle} disabled={!!busy || !!pending} />
          <div className="font-semibold mt-4" role="status">
            {daysLabel(selected.days)} за {rubles(selected.amount)}
            {selected.saved > 0 && <p className="text-sm">Экономия {rubles(selected.saved)}</p>}
          </div>
          <p className="ui-secondary mt-1">Без автопродления. Если у получателя есть бесплатный доступ или Premium, подарок продлит его. Иначе срок начнётся при получении.</p>
          {consent}
          <CheckoutActions
            onPay={method => pay('gift', '/api/gifts/buy', { days: selected.days, amount: selected.amount }, method)}
            disabled={!offerAccepted || !!busy || !!pending}
            creating={busy === 'gift'}
          />
        </section> : <p className="ui-card ui-secondary" role="status">Покупка подарков сейчас недоступна.</p>}
      </div>
      {isOfferOpen && <OfferPage checkout onBack={() => setIsOfferOpen(false)} />}
    </Page>;
  }
  return (
    <Page title={title} onBack={onBack}>
      <div className="ui-stack">
        <section className={`ui-card ${premiumOnly ? 'billing-premium' : ''}`}>
          {premiumOnly ? <>
            <h3 className="text-lg font-semibold flex items-center gap-2 mb-3"><Sparkles size={20} className="text-[var(--ui-gold)]" /><ClayText text={paidPremium ? 'Premium активен' : 'Бесплатный доступ'} /></h3>
            {profile.free_access_until && <Row label="Бесплатно до" value={new Date(profile.free_access_until).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })} />}
            {paidPremium && <Row label="Premium до" value={formatDate(profile.access_expires_at)} />}
            {!profile.has_active_subscription && <Row label="Автопродление" value="выключено" />}
          </> : <>
            <h3 className="text-lg font-semibold flex items-center gap-2 mb-2"><BalanceLeaf size={20} /><ClayText text={`Баланс: ${formatLeaves(balance)}`} /></h3>
            <p className="ui-secondary">Оплачивай функции листиками по мере использования{paymentsEnabled ? ' или подключи Premium' : ''}. Если функция не сработала, листики возвращаются.</p>
            {profile.balance_before_exchange > 0 && <details className="mt-3 ui-secondary">
              <summary className="font-semibold cursor-pointer">Как изменился баланс</summary>
              <p className="mt-2">При смене курса каждые 30 прежних листиков заменили одним новым и округлили остаток вверх.</p>
              <p>До пересчёта — {formatLeaves(profile.balance_before_exchange)}, сразу после — {formatLeaves(Math.ceil(profile.balance_before_exchange / 30))}.</p>
            </details>}
          </>}
        </section>
        {renewalControls}
        {pendingNote}
        <button type="button" className="ui-card flex items-center gap-3 text-left" disabled={!!busy}
          onClick={() => { setOfferAccepted(false); setShowGifts(true); }}>
          <img src={giftArt} alt="" width="44" height="44" />
          <span className="flex-1 font-semibold"><ClayText text="Подарить Premium" /></span>
          <ChevronRight size={18} />
        </button>
        {!paymentsEnabled && !paidPremium && <p className="ui-card ui-secondary" role="status">{profile.free_access ? 'Покупка Premium сейчас недоступна.' : 'Пополнение баланса и покупка Premium сейчас недоступны.'}</p>}
        {!premiumOnly && <div className="ui-segmented" role="tablist" aria-label="Способ оплаты">
          {['balance', 'premium'].map(value => <button key={value} id={`${id}-${value}`} type="button" role="tab" aria-controls={`${id}-panel-${value}`} aria-selected={mode === value} onClick={() => setMode(value)} disabled={!!busy}>{value === 'balance' ? <><BalanceLeaf size={16} aria-hidden="true" /> С баланса</> : <><Sparkles size={16} aria-hidden="true" /> Premium</>}</button>)}
        </div>}
        <section id={`${id}-panel-${mode}`} role={premiumOnly ? undefined : 'tabpanel'} aria-labelledby={premiumOnly ? undefined : `${id}-${mode}`} className={`ui-card ${mode === 'premium' ? 'billing-premium' : ''}`}>
          {mode === 'balance' ? <>
            <h3 className="text-lg font-semibold mb-3"><ClayText text="Оплата с баланса" /></h3>
            <div className="mb-6">{FEATURE_PRICES.map(([key, label]) => <div key={key} className="mb-3"><Row label={label} value={formatLeaves(prices[key])} /><p className="ui-secondary text-sm">{SERVICE_DESCRIPTIONS[key]}</p></div>)}</div>
            {paymentsEnabled && <>
              <h4 className="font-semibold"><ClayText text="Пополнить баланс" /></h4>
              <p className="ui-secondary mb-3">1 листик = {rubles(prices.rubles_per_leaf)}</p>
              <div className="grid grid-cols-3 gap-2 mb-4">
                {LEAF_PACKS.map(count => {
                  const selected = isAmountValid && leaves === count;
                  const cost = rubles(count * prices.rubles_per_leaf);
                  return <button key={count} type="button" aria-pressed={selected} aria-label={`${formatLeaves(count)} за ${cost}`}
                    onClick={() => setQuantity(String(count))} disabled={!!busy}
                    className={`clay-raised-sm rounded-xl py-2 text-sm ${selected ? 'bg-[var(--ui-text)] text-rose-950' : 'bg-rose-950 text-[var(--ui-text)]'}`}>
                    <span className="flex items-center justify-center gap-1 font-bold"><BalanceLeaf size={16} />{count.toLocaleString('ru-RU')}</span>
                    <span className="text-xs">{cost}</span>
                  </button>;
                })}
              </div>
              <label className="ui-secondary block" htmlFor={`${id}-leaves`}>Количество листиков</label>
              <input id={`${id}-leaves`} inputMode="numeric" pattern="[0-9]+" disabled={!!busy} value={quantity}
                aria-invalid={!isAmountValid} aria-describedby={`${id}-total`}
                onChange={event => setQuantity(event.target.value)} className="ui-input mt-2" />
              <p id={`${id}-total`} className="mt-2 font-semibold" role="status">
                {isAmountValid ? `${formatLeaves(leaves)} за ${rubles(amount)}`
                  : `Введи целое число от ${prices.min_topup_leaves} до ${prices.max_topup_leaves.toLocaleString('ru-RU')}.`}
              </p>
              {consent}
              <CheckoutActions
                onPay={method => pay('topup', '/api/balance/topup', { leaves, amount }, method)}
                disabled={!isAmountValid || !offerAccepted || !!busy || !!pending}
                creating={busy === 'topup'}
              />
            </>}
          </> : <>
            <div className="flex items-center gap-3 mb-4">
              <span className="billing-premium__icon" aria-hidden="true"><Sparkles size={22} /></span>
              <div>
                <h3 className="text-xl font-semibold leading-7"><ClayText text="Premium" /></h3>
                <p className="text-[var(--ui-gold)] font-semibold">{prices.premium} ₽ за {premiumDays} дней</p>
              </div>
            </div>
            {profile.free_access && !paidPremium && <p className="mb-4">При покупке сейчас {premiumDays} дней Premium добавятся после бесплатного периода.</p>}
            <p className="ui-secondary mb-4">Все функции с ИИ без ограничений:</p>
            <ul className="flex flex-col gap-3">{PREMIUM_BENEFITS.map(item => <li key={item} className="flex gap-3 text-base leading-6"><Check size={20} className="text-[var(--ui-gold)] shrink-0 mt-0.5" /><span>{item}</span></li>)}</ul>
            {paidPremium && <p className="ui-secondary mt-5">Все возможности Premium уже доступны.</p>}
            {!paidPremium && paymentsEnabled && (profile.premium_autorenew && profile.autorenew_amount != null ? (
              <p className="ui-secondary mt-5">Чтобы оплатить новый период вручную, сначала отключи текущее автопродление.</p>
            ) : <>
              <p className="ui-secondary text-sm mt-4">
                {purchaseTerms ? 'ЮKassa сохранит банковскую карту. О списании сообщим в Telegram не менее чем за сутки. Отключить продление можно в этом разделе.' : `Разовая оплата за ${premiumDays} дней доступа.`}
              </p>
              {profile.premium_autorenew && <label className="flex items-start gap-3 ui-secondary mt-4">
                <input type="checkbox" checked={autorenewAccepted} onChange={event => setAutorenewAccepted(event.target.checked)} disabled={!!busy || !!pending} className="ui-checkbox mt-px" />
                <span>Согласен на автоматическое списание {prices.premium} ₽ каждые {premiumDays} дней с привязанной карты</span>
              </label>}
              {consent}
              <CheckoutActions
                onPay={method => pay('premium', '/api/subscription/buy', purchaseTerms, method)}
                disabled={!offerAccepted || !!busy || !!pending}
                creating={busy === 'premium'}
                cardOnly={!!purchaseTerms}
              />
            </>)}
          </>}
        </section>
        <section className="ui-card">
          <h3 className="text-lg font-semibold mb-3"><ClayText text="Как получить услугу" /></h3>
          <DeliveryInformation premiumOnly={premiumOnly} freeAccess={profile.free_access} paymentsEnabled={paymentsEnabled} />
          <details className="mt-5"><summary className="font-semibold py-2">Контакты и реквизиты</summary><div className="mt-3"><ContactInformation /></div></details>
        </section>
      </div>
      {isOfferOpen && <OfferPage checkout onBack={() => setIsOfferOpen(false)} />}
    </Page>
  );
}

function CheckoutActions({ onPay, disabled, creating, cardOnly = false }) {
  return (
    <div className="flex flex-col gap-2" aria-busy={creating}>
      {!cardOnly && <button type="button" onClick={() => onPay('sbp')} disabled={disabled} className="ui-button ui-button--primary">
        Оплатить через СБП
      </button>}
      <button type="button" onClick={() => onPay()} disabled={disabled} className={`ui-button ${cardOnly ? 'ui-button--primary' : 'ui-button--outline'}`}>
        {cardOnly ? 'Оплатить картой' : 'Другие способы оплаты'}
      </button>
      {creating && <p className="ui-secondary text-center" role="status">Создаю платёж…</p>}
    </div>
  );
}

function PendingNote({ kind, url, onClose, canChangeAmount }) {
  const reopen = event => {
    if (!isTelegram) return;
    event.preventDefault();
    WebApp.openLink(url);
  };
  return <section className="ui-card">
    <p role="status" className="font-semibold">Ждём подтверждения оплаты {kind === 'gift' ? 'подарка' : kind === 'premium' ? 'подписки' : 'пополнения'}</p>
    <p className="ui-secondary mt-2">Чтобы создать новый платёж, закрой прежнюю форму в браузере без оплаты.</p>
    <div className="flex flex-col gap-2 mt-4">
      {url && <a href={url} onClick={reopen} className="ui-button ui-button--primary">Вернуться к оплате</a>}
      <button type="button" onClick={onClose} className="ui-button ui-button--outline">
        {canChangeAmount ? 'Изменить сумму' : 'Выйти из оплаты'}
      </button>
    </div>
  </section>;
}

function Row({ label, value }) {
  return <div className="flex items-baseline justify-between gap-3 py-2 text-sm"><span className="text-[var(--ui-secondary)]">{label}</span><span className="font-semibold text-right shrink-0">{value}</span></div>;
}
