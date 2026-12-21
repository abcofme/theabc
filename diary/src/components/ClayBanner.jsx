import { useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp } from './ClayIcon';
import ClayText from './ClayText';
import { useTheme } from '../context/theme';
import './clay-banner.css';

const artwork = import.meta.glob('../assets/{profile,reports,tests}/*-handmade*.webp', { eager: true, query: '?url', import: 'default' });
const lightArtwork = Object.fromEntries(Object.entries(artwork)
  .filter(([path]) => path.endsWith('-handmade.webp'))
  .map(([path, url]) => [url, artwork[path.replace('.webp', '-light.webp')]]));

// В каталоге и на вложенных страницах обложку определяет одна и та же иллюстрация.
const coverNames = new Map(Object.entries(artwork).map(([path, url]) => [
  url, path.split('/').pop().split('-handmade')[0],
]));

// В каталоге под обложкой видны подсказка и статус, на странице разбора остаётся сам арт.
export default function ClayBanner({ id, title, description, image, expanded, onClick, controlsId, badge, badgeAccent = false, kind, question, chevron = false, disabled = false, locked = false, meta, aside }) {
  const { theme, winter } = useTheme();
  const [isLoaded, setIsLoaded] = useState(false);
  const interactive = typeof onClick === 'function';
  const minimal = kind === 'report' || kind === 'profile';
  const Container = interactive ? 'button' : 'div';
  const Heading = interactive ? 'h3' : 'h2';
  const titleId = `clay-banner-title-${id}`;
  const descriptionId = `clay-banner-description-${id}`;
  const ActionIcon = expanded ? ChevronUp : chevron ? ChevronDown : ChevronRight;
  const left = meta ?? (badge ? <span className={`clay-banner__badge ${badgeAccent ? 'clay-banner__badge--accent' : ''}`}>{badge}</span> : <span className="clay-banner__caption">{description}</span>);
  const hasMeta = !!aside || !!meta || (!minimal && (interactive || badge));
  const categoryIntro = interactive && kind === 'test' && (
    <p className="clay-banner__intro ui-secondary" id={descriptionId}>
      <strong>{question}</strong>{' '}{description}
      {badge && <span className="sr-only"> {badge}</span>}
    </p>
  );

  return (
    <Container
      className={`clay-banner${minimal ? ' clay-banner--minimal' : ''}`}
      data-banner-kind={kind}
      data-locked={locked || undefined}
      {...(interactive ? {
        type: 'button',
        onClick,
        disabled,
        'aria-expanded': expanded,
        'aria-controls': controlsId,
        'aria-labelledby': titleId,
        'aria-describedby': descriptionId,
      } : {})}
    >
      {!categoryIntro && (!winter || interactive) && (
        <p className="sr-only" id={descriptionId}>{[description, badge].filter(Boolean).join('. ')}</p>
      )}
      {winter ? (
        <div className="winter-cover" data-cover={coverNames.get(image)}>
          <div className="winter-cover__body">
            {!interactive && (question || kind === 'profile') ? (
              <p className="winter-cover__question">{question || description}</p>
            ) : (
              <ClayText as={Heading} className="winter-cover__title" id={titleId} text={title} />
            )}
            {interactive && (
              <div className="winter-cover__meta" aria-hidden="true">
                {left}
                <ActionIcon size={16} />
              </div>
            )}
            {aside}
          </div>
          <span className="winter-figure clay-banner__art is-loaded" aria-hidden="true" />
        </div>
      ) : (
        <>
          <img
            className={`clay-banner__art ${isLoaded ? 'is-loaded' : ''}`}
            ref={img => { if (img?.complete && img.naturalWidth && !isLoaded) setIsLoaded(true); }}
            onLoad={() => setIsLoaded(true)}
            src={theme === 'light' ? lightArtwork[image] || image : image} alt="" width="960" height="400" decoding="async" draggable="false"
          />
          {/* The sculpted heading is baked into the art; retain one accessible text label. */}
          <Heading className="sr-only" id={titleId}>{title}</Heading>
          {categoryIntro}
          {minimal && !hasMeta && interactive && <span className="clay-banner__arrow" aria-hidden="true"><ActionIcon size={22} /></span>}
          {hasMeta && (
            <span className="clay-banner__meta" aria-hidden="true">
              {(!minimal || meta) && <span className="clay-banner__left">{left}</span>}
              {aside}
              {interactive && <ActionIcon size={20} className="shrink-0" />}
            </span>
          )}
        </>
      )}
      {winter && categoryIntro}
    </Container>
  );
}
