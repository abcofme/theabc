import { subjects } from '../picker.js';
import { signals } from '../testFit.js';
import { beginMessage } from './conversation.js';

export function testContext(state) {
  const { turns, style, outgoing } = state;
  if (outgoing.discussId) return { discuss_test_id: outgoing.discussId, allow_offer: false };
  const previous = turns.filter(t => !t.choice).at(-1)?.words;
  const ids = signals(outgoing.choice ? previous : outgoing.words);
  const offered = turns.some(t => t.test?.kind === 'offer' || t.discussId);
  return {
    allow_offer: !offered && style !== 'listen',
    ...(ids.length === 1 ? { hint_test_id: ids[0] } : {}),
  };
}

export function discussTest(state, id) {
  const next = beginMessage({ ...state, words: 'Тест пройден · ' + subjects[id][0] }, Date.now());
  return { ...next, words: state.words, outgoing: { ...next.outgoing, choice: true, discussId: id } };
}

export function dismissTest(state, offer) {
  return { ...state, turns: state.turns.map(turn => turn.test === offer
    ? { ...turn, test: { ...offer, dismissed: true } } : turn) };
}
