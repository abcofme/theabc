import ClayText from '../../../components/ClayText';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import ResultContent from '../../../components/ResultContent';
import ScreenState from '../../../components/ScreenState';
import { useProfile } from '../../../context/profile';
import { Lock, UserMinus } from '../../../components/ClayIcon';
import Page from '../../../components/Page';
import Spinner from '../../../components/Spinner';
import GenerationProgress from '../../../components/GenerationProgress';
import { useErrorHandler } from '../../../navigation/appNav';
import { api, apiStream } from '../../../utils/api';
import { friendName } from './friends';
import { currentUser } from '../../../utils/platform';
import { reportText, sides } from './talkHelpers';
import useRemoveFriend from './useRemoveFriend';
import { formatLeaves } from '../../diary/utils';

const GENDERS = ['Мужской', 'Женский'];
const Conversation = import.meta.env.BASE_URL === '/test/' ? lazy(() => import('./Conversation')) : null;

function Choice({ options, value, onChange }) {
  return (
    <div className="ui-segmented">
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}

        >
          {label}
        </button>
      ))}
    </div>
  );
}

// Друг: готовый анализ совместимости, форма для нового или почему он пока недоступен.
// Пол спрашиваем, только если он нужен (партнерская совместимость) и еще не известен
export default function FriendPage({ friend, myGender: knownMyGender, myPortrait, onBack, onChanged, onPortrait, relation, onPlay }) {
  const handleError = useErrorHandler();
  const { refreshProfile, profile, isPremium } = useProfile();
  const generating = useRef(false);
  const [retry, setRetry] = useState(0);
  const name = friendName(friend);
  const canCompare = myPortrait && friend.has_portrait;
  const format = relation === 'partner' ? 'partner' : 'friendly';
  const hasReport = friend.has_compatibility && (!relation || friend.report_type === format);
  const [mode, setMode] = useState(hasReport ? 'loading' : 'form'); // loading | view | form | generating
  const [content, setContent] = useState(null);
  const [type, setType] = useState(format);
  const [myGender, setMyGender] = useState(knownMyGender || '');
  const [friendGender, setFriendGender] = useState(friend.gender || '');
  const [side, setSide] = useState(friend.report_side);
  const me = Conversation && currentUser();

  useEffect(() => {
    if (!hasReport) return;
    api(`/api/friends/compatibility/${friend.id}`)
      .then(data => { setContent(data.content); setMode('view'); })
      .catch(() => setMode('error'));
  }, [friend.id, hasReport, retry]);

  const needsGender = type === 'partner';
  const canSubmit = !needsGender || (myGender && friendGender);

  const generate = async () => {
    if (generating.current) return;
    generating.current = true;
    setMode('generating');
    try {
      const data = await apiStream('/api/friends/compatibility', {
        friend_id: friend.id,
        type,
        my_gender: needsGender ? myGender : '',
        friend_gender: needsGender ? friendGender : '',
      });
      setContent(data.content);
      setSide(1);
      setMode('view');
      onChanged?.();
      refreshProfile();
    } catch (err) {
      setMode('form');
      handleError(err);
    } finally { generating.current = false; }
  };

  const removeFriend = useRemoveFriend(() => { onChanged?.(); onBack(); });

  return (
    <Page title={name} onBack={onBack}>
      <div className="ui-stack">
        {Conversation && mode !== 'generating' && mode !== 'loading' && <Suspense fallback={<Spinner />}>
          <Conversation content={mode === 'view' ? content : null} onPlay={onPlay} />
        </Suspense>}
        {!canCompare && !hasReport ? (
          <section className="ui-card">
            <div className="flex gap-3">
              <Lock size={18} className="shrink-0 mt-0.5 text-[var(--ui-secondary)]" />
              <p className="text-sm text-[var(--ui-secondary)] leading-relaxed">
                {Conversation ? (myPortrait ? 'Осталось дождаться второго портрета.' :
                  'Для полного отчёта нужны оба портрета. В карточки можно играть уже сейчас.') : myPortrait
                  ? `Совместимость откроется, когда у ${name} появится портрет личности.`
                  : 'Совместимость откроется, когда у вас обоих будет портрет личности.'}
              </p>
            </div>
            {!myPortrait && onPortrait && <button className="ui-button ui-button--primary mt-3" onClick={onPortrait}>Собрать мой портрет</button>}
          </section>
        ) : mode === 'loading' ? (
          <Spinner />
        ) : mode === 'error' ? (
          <ScreenState error title="Не удалось загрузить совместимость" onRetry={() => { setMode('loading'); setRetry(value => value + 1); }} />
        ) : mode === 'generating' ? (
          <section className="ui-card">
            <GenerationProgress text="Анализ совместимости..." />
          </section>
        ) : mode === 'view' && content ? (
          <>
            {Conversation && <div className="ui-card" aria-label="Участники отчёта">
              {sides(side, me?.first_name || (me?.username && '@' + me.username), name)
                .map((label, index) => <p key={index} className="font-bold wrap-anywhere">{index ? '②' : '①'} {label}</p>)}
            </div>}
            <ResultContent content={Conversation ? reportText(content) : content} contents={false} variant="document" clayHeadings />
            {canCompare && (
              <button onClick={() => setMode('form')} className="ui-button ui-button--outline">
                Пересчитать совместимость
              </button>
            )}
          </>
        ) : (
          <section className="ui-card flex flex-col gap-5">
            {relation ? <ClayText as="h3" className="text-lg" text={needsGender ? 'Партнёрская совместимость' : 'Дружеская совместимость'} /> : <div>
              <p className="text-[var(--ui-text)] font-bold mb-3"><ClayText text="Какая совместимость?" /></p>
              <Choice options={[['friendly', 'Дружеская'], ['partner', 'Партнерская']]} value={type} onChange={setType} />
            </div>}
            {needsGender && !knownMyGender && (
              <div>
                <p className="text-[var(--ui-secondary)] text-sm mb-2">Ваш пол (спросим один раз):</p>
                <Choice options={GENDERS.map(g => [g, g])} value={myGender} onChange={setMyGender} />
              </div>
            )}
            {needsGender && !friend.gender && (
              <div>
                <p className="text-[var(--ui-secondary)] text-sm mb-2">Пол: {name}</p>
                <Choice options={GENDERS.map(g => [g, g])} value={friendGender} onChange={setFriendGender} />
              </div>
            )}
            {!isPremium && <p className="ui-secondary">За сравнение спишется {formatLeaves(profile.prices.compatibility)}.</p>}
            {friend.has_compatibility && <p className="ui-secondary">Новый отчёт заменит предыдущий у вас обоих.</p>}
            <button
              onClick={generate}
              disabled={!canSubmit}
              className="ui-button ui-button--primary"
            >
              {onPortrait ? 'Сравнить портреты' : 'Узнать совместимость'}
            </button>
          </section>
        )}

        <button onClick={() => removeFriend(friend)} className="ui-button ui-button--quiet">
          <UserMinus size={16} /> Удалить из друзей
        </button>
      </div>
    </Page>
  );
}
