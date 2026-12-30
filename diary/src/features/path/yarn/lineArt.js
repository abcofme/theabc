import stack from '../../../assets/bonuses/all_tests.webp';
import couple from '../../../assets/bonuses/compatibility.webp';
import calendar from '../../../assets/bonuses/diary_week.webp';
import checklist from '../../../assets/bonuses/first_test.webp';
import letter from '../../../assets/bonuses/friend_invited.webp';
import medal from '../../../assets/bonuses/report_competence.webp';
import bubbles from '../../../assets/bonuses/report_effective_reactions.webp';
import flame from '../../../assets/bonuses/report_energy.webp';
import repeat from '../../../assets/bonuses/report_repeating_events.webp';
import star from '../../../assets/ember/star.webp';
import alert from '../../../assets/icons/alert-triangle.webp';
import bell from '../../../assets/icons/bell.webp';
import brain from '../../../assets/icons/brain.webp';
import leaf from '../../../assets/icons/leaf.webp';
import pencil from '../../../assets/icons/pen-line.webp';
import plane from '../../../assets/icons/send.webp';
import unsure from '../../../assets/intro/pondering.webp';
import moon from '../../../assets/intro/topic-rest.webp';
import mirror from '../../../assets/intro/topic-self.webp';
import work from '../../../assets/intro/topic-work.webp';
import backpack from '../../../assets/pairs/adventures.webp';
import heart from '../../../assets/pairs/care.webp';
import dreams from '../../../assets/pairs/dreams.webp';
import cup from '../../../assets/pairs/everyday.webp';
import friends from '../../../assets/pairs/friendship.webp';
import home from '../../../assets/pairs/future.webp';
import camera from '../../../assets/pairs/memories.webp';
import compass from '../../../assets/profile/portrait-symbols/career.webp';

const art = {
  topic: { talk: bubbles, chat: letter, task: work, news: bell, alone: cup, other: camera },
  place: {
    close: heart, friend: friends, colleague: work, lead: medal, stranger: compass,
    pair: letter, family: home, work, group: friends,
    study: backpack, home, own: star,
    me: mirror, people: couple, future: calendar, money: medal,
    rest: cup, hobby: heart, walk: leaf, alone: mirror, road: compass,
    morning: cup, day: leaf, evening: dreams, night: moon, all: calendar, other: unsure,
  },
  event: {
    cut: bubbles, support: heart, judge: bell, conflict: flame, bond: couple,
    silent: letter, short: plane, happy: star,
    done: medal, wrong: alert, over: stack, wait: calendar,
    chance: compass, plans: repeat, relief: checklist,
    calm: leaf, alone: mirror, inspire: dreams, other: pencil,
  },
  evidence: { said: bubbles, saw: checklist, guess: brain, unknown: unsure },
  feel: {
    hurt: heart, anger: flame, sad: dreams, tired: moon, shame: mirror, worry: bell,
    calm: leaf, joy: star, proud: medal, hope: compass, regret: repeat, mixed: stack,
  },
  sense: { tension: flame, light: leaf, heavy: backpack, unknown: unsure },
  wish: {
    voice: bubbles, respect: mirror, clear: checklist, rest: cup, space: leaf,
    help: friends, plan: compass, bond: couple, support: heart, wait: calendar,
    thanks: letter, repeat, share: plane, keep: camera, pride: medal, unknown: unsure,
  },
};

// Numeric answer IDs are local to the event or wish in questions.js.
const thoughts = {
  cut: [bubbles, brain, mirror, bell],
  silent: [letter, bell, calendar, plane],
  short: [flame, checklist, calendar, letter],
  judge: [alert, mirror, checklist, bubbles],
  conflict: [bubbles, repeat, heart, leaf],
  support: [friends, bubbles, bell, mirror],
  bond: [mirror, bubbles, couple, heart],
  done: [medal, leaf, plane, star],
  wrong: [stack, compass, bubbles, flame],
  over: [bell, backpack, cup, stack],
  wait: [alert, calendar, compass, leaf],
  chance: [compass, backpack, star, calendar],
  plans: [compass, heart, flame, cup],
  relief: [leaf, checklist, friends, calendar],
  happy: [camera, repeat, heart, plane],
  calm: [cup, leaf, camera, moon],
  alone: [home, letter, bubbles, mirror],
  inspire: [compass, camera, bubbles, medal],
  other: [repeat, mirror, compass, heart],
};

const actions = {
  voice: [bubbles, brain, calendar],
  respect: [alert, couple, moon],
  clear: [bubbles, checklist, calendar],
  rest: [cup, checklist, leaf],
  space: [brain, stack, mirror],
  help: [friends, calendar, star],
  plan: [bell, bubbles, compass],
  bond: [couple, letter, leaf],
  support: [bubbles, friends, medal],
  wait: [moon, calendar, work],
  thanks: [bubbles, letter, friends],
  repeat: [calendar, couple, repeat],
  share: [friends, plane, camera],
  keep: [brain, camera, moon],
  pride: [flame, backpack, star],
  unknown: [calendar, couple, leaf],
};

export function lineArt({ step, answers }, choice) {
  const { id, own } = choice;
  if (own) return pencil;
  if (step.id === 'thought') {
    if (id === 'own') return pencil;
    return thoughts[answers.event]?.[id] ?? unsure;
  }
  if (step.id === 'action') {
    if (id === 'pause') return dreams;
    const icons = answers.event === 'silent' && answers.wish === 'clear'
      ? [bubbles, letter, calendar]
      : actions[answers.wish];
    return icons?.[id] ?? unsure;
  }
  return art[step.id]?.[id] ?? unsure;
}
