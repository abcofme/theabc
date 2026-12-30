import { subjects } from '../picker.js';
import { signals } from '../testFit.js';
import { beginMessage } from './conversation.js';

export function askResult(state, { testId, progressId, question }) {
  if (!question || state.outgoing) return state;
  const next = beginMessage({ ...state, words: question }, Date.now());
  return { ...next, words: state.words, outgoing: {
    ...next.outgoing, choice: true, resultQuestion: { testId, progressId },
  } };
}

export function profileQuestion(state, question) {
  if (!question || state.outgoing) return state;
  const next = beginMessage({ ...state, words: question }, Date.now());
  return { ...next, words: state.words, outgoing: { ...next.outgoing, choice: true, profileQuestion: true } };
}

// Если за вопросом о тестах идут лишь уточнения, в ответе может не быть события.
// Тогда оставляем намерение автора, без приписывания ему выводов дневника.
export function profileDraft(state, summary) {
  const first = state.turns[0];
  if (summary || !first?.profileQuestion) return summary;
  return discussionDraft({ ...state, turns: [first] }) || summary;
}

export function discussionDraft(state, discussion) {
  const first = state.turns[0];
  if (!first || state.prepared || state.draft || state.turns.some(t => !t.choice) || state.outgoing) return null;
  const question = state.turns.find(t => t.profileQuestion || (t.resultQuestion && !t.discussId));
  const q = discussion?.question || question?.words;
  if (!q && first.discussId && subjects[first.discussId]) {
    return 'Хочу разобраться, что для меня значит результат теста «' + subjects[first.discussId][0] + '».';
  }
  if (!q) return null;
  return 'Хочу понять, ' + q[0].toLowerCase() + q.slice(1).replace(/\?$/, '.');
}

export function testContext(state, discussion) {
  const { turns, style, outgoing } = state;
  if (outgoing.discussId) return { discuss_test_id: outgoing.discussId, allow_offer: false };
  const target = outgoing.resultQuestion || discussion || turns.findLast(t => t.resultQuestion)?.resultQuestion;
  if (target) return {
    allow_offer: false, discussion: {
      test_id: target.testId, progress_id: target.progressId,
      opening: !!outgoing.resultQuestion || turns.length === 0, suggested: !!outgoing.resultQuestion,
    },
  };
  if (outgoing.profileQuestion) return { allow_offer: false };
  const previous = turns.filter(t => !t.choice).at(-1)?.words;
  const ids = signals(outgoing.choice ? previous : outgoing.words);
  const offered = turns.some(t => t.test?.kind === 'offer' || t.discussId);
  return {
    allow_offer: !offered && style !== 'listen',
    ...(ids.length === 1 ? { hint_test_id: ids[0] } : {}),
  };
}

export function discussTest(state, id, progressId) {
  const next = beginMessage({ ...state, words: 'Тест пройден · ' + subjects[id][0] }, Date.now());
  return { ...next, words: state.words, outgoing: { ...next.outgoing, choice: true, discussId: id,
    ...(progressId ? { resultQuestion: { testId: id, progressId } } : {}) } };
}

export function dismissTest(state, offer) {
  return { ...state, turns: state.turns.map(turn => turn.test === offer
    ? { ...turn, test: { ...offer, dismissed: true } } : turn) };
}
