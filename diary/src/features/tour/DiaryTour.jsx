import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useBackHandler } from '../../navigation/backStack';
import { readJourney } from '../path/journey';
import DiaryMascot from '../profile/DiaryMascot';
import FirstSteps from './FirstSteps';
import { lesson, newReader, placement, steps } from './steps';
import './tour.css';

function targets(id, tabs) {
  const journal = document.querySelector('.app-main[data-tab="diary"] [data-journal]');
  if (!journal) return [];
  if (id === 'games') return [...journal.querySelectorAll('.journal-games > button:nth-child(-n+2)')];
  if (id === 'map') return [...journal.querySelectorAll('.week-card-button')];
  const nav = document.querySelectorAll('.clay-navigation__item');
  return [nav[tabs.findIndex(tab => tab.id === id)]].filter(Boolean);
}

function bounds(nodes) {
  const boxes = nodes.map(node => node.getBoundingClientRect());
  return {
    left: Math.min(...boxes.map(r => r.left)) - 5,
    top: Math.min(...boxes.map(r => r.top)) - 5,
    right: Math.max(...boxes.map(r => r.right)) + 5,
    bottom: Math.max(...boxes.map(r => r.bottom)) + 7,
  };
}

function Spotlight({ tabs, close }) {
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;
  const frame = useRef(null);
  const ring = useRef(null);
  const tip = useRef(null);
  const back = () => index ? setIndex(index - 1) : close();
  useBackHandler(true, back, { keepLayout:true });

  useLayoutEffect(() => {
    const pane = document.querySelector('.app-main');
    const scroll = pane.scrollTop;
    const previous = document.activeElement;
    pane.dataset.touring = 'true';
    const exit = event => {
      if (event.key === 'Escape') close();
      if (event.key === 'Enter' && event.target === tip.current) tip.current.querySelector('.tour-next').click();
      if (event.key !== 'Tab') return;
      const buttons = [...tip.current.querySelectorAll('button')];
      const from = buttons.indexOf(document.activeElement);
      event.preventDefault();
      buttons[(from + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
    };
    document.addEventListener('keydown', exit);
    return () => {
      document.removeEventListener('keydown', exit);
      delete pane.dataset.touring;
      pane.scrollTop = scroll;
      previous?.focus?.({preventScroll:true});
    };
  }, [close]);

  useLayoutEffect(() => {
    const pane = document.querySelector('.app-main');
    const stage = frame.current;
    const bubble = tip.current;
    const light = ring.current;
    const nav = document.querySelector('.clay-navigation');
    const buttons = targets(step.id, tabs);
    if (!buttons.length || !nav) { close(); return; }
    const interact = event => {
      if (bubble.contains(event.target)) return;
      if (buttons.some(button => button.contains(event.target))) requestAnimationFrame(close);
      else { event.stopPropagation(); event.preventDefault(); }
    };
    const align = () => {
      const rect = stage.getBoundingClientRect();
      const inPane = pane.contains(buttons[0]);
      const box = bounds(buttons);
      if (inPane) {
        const bottom = nav.getBoundingClientRect().top - 12;
        const top = Math.max(rect.top, pane.getBoundingClientRect().top + 8);
        const dy = box.bottom > bottom ? box.bottom - bottom : Math.min(0, box.top - top);
        if (dy) pane.scrollTop += dy;
      }
      const spot = bounds(buttons);
      const pos = placement(spot, rect, bubble.offsetWidth, bubble.firstChild.scrollHeight + 2);
      Object.assign(light.style, {
        left:spot.left+'px', top:spot.top+'px', width:(spot.right-spot.left)+'px', height:(spot.bottom-spot.top)+'px',
      });
      Object.assign(bubble.style, { left:pos.left+'px', top:pos.top+'px', maxHeight:pos.free+'px' });
      bubble.style.setProperty('--tip-x', pos.arrow+'px');
      bubble.dataset.side = pos.above ? 'above' : 'below';
    };
    align();
    bubble.firstChild.scrollTop = 0;
    bubble.focus({preventScroll:true});
    const observer = new ResizeObserver(align);
    for (const element of [...buttons, stage, pane, bubble, nav]) observer.observe(element);
    const scheduled = requestAnimationFrame(align);
    document.addEventListener('click', interact, true);
    window.visualViewport?.addEventListener('resize', align);
    return () => {
      cancelAnimationFrame(scheduled);
      observer.disconnect();
      document.removeEventListener('click', interact, true);
      window.visualViewport?.removeEventListener('resize', align);
    };
  }, [step, tabs, close]);

  return createPortal(<div className="diary-tour" role="dialog" aria-modal="true" aria-label="Знакомство с Азбукой" ref={frame}>
    <div className="tour-light" ref={ring} aria-hidden="true" />
    <section className="tour-tip" ref={tip} tabIndex={-1} aria-labelledby="tour-title" aria-describedby="tour-description"><div className="tour-content">
      <div className="tour-top">
        <div className="tour-dots" aria-label={'Шаг '+(index+1)+' из '+steps.length}>
          {steps.map(({id}, n) => <i key={id} data-done={n<index} data-current={n===index} />)}
        </div>
        <button type="button" className="tour-skip" onClick={close}>{last ? 'Закрыть' : 'Пропустить'}</button>
      </div>
      <div key={step.id} className="tour-message" aria-live="polite">
        <DiaryMascot decorative initial={step.pose} active />
        <div><h2 id="tour-title">{step.title}</h2><p id="tour-description">{step.copy}</p></div>
      </div>
      <div className="tour-actions">
        {index > 0 && <button type="button" className="tour-prev" aria-label="Предыдущий шаг" onClick={back}><ArrowLeft /></button>}
        <button type="button" className="tour-next" onClick={last ? close : () => setIndex(index + 1)}>
          {last ? <>В дневник <Check /></> : <>Дальше <ArrowRight /></>}
        </button>
      </div>
    </div></section>
  </div>, document.body);
}

export default function DiaryTour({ tabs, stage, initial, active, replay, profile }) {
  const [mode] = useState(() => {
    const requested = replay || active && new URLSearchParams(location.search).get('tour') === '1';
    if (requested) return lesson(stage) ? 'practice' : 'overview';
    return active && initial && newReader(profile, readJourney()) ? 'practice' : null;
  });
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(false);
  const close = useCallback(() => setClosed(true), []);
  useLayoutEffect(() => {
    if (!mode || closed || !active) return;
    const url = new URL(location.href);
    if (url.searchParams.get('tour') === '1') {
      url.searchParams.delete('tour');
      history.replaceState(history.state, '', url);
    }
    if (mode !== 'overview') return;
    const observer = new MutationObserver(check);
    const timeout = setTimeout(close, 8000);
    function check() {
      if (!targets('map').length || !targets('games').length) return;
      observer.disconnect();
      clearTimeout(timeout);
      setReady(true);
    }
    observer.observe(document.querySelector('.app-main'), {childList:true, subtree:true});
    check();
    return () => { observer.disconnect(); clearTimeout(timeout); };
  }, [active, closed, mode, close]);

  if (!mode || closed || !active) return null;
  if (mode === 'practice') {
    const step = lesson(stage);
    return step ? <FirstSteps key={stage} step={step} close={close} /> : null;
  }
  return ready && <Spotlight tabs={tabs} close={close} />;
}
