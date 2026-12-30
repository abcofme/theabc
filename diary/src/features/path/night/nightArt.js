import work from '../../../assets/intro/topic-work.webp';
import chat from '../../../assets/bonuses/report_effective_reactions.webp';
import plans from '../../../assets/reports/memory-calendar.webp';
import feeling from '../../../assets/reports/my-values.webp';
import send from '../../../assets/icons/send.webp';
import thought from '../../../assets/icons/brain.webp';
import friend from '../../../assets/pairs/friendship.webp';
import trip from '../../../assets/pairs/adventures.webp';
import cup from '../../../assets/pairs/everyday.webp';
import quiet from '../../../assets/pairs/dreams.webp';
import worry from '../../../assets/icons/bell.webp';
import joy from '../../../assets/ember/joy.webp';
import calm from '../../../assets/icons/leaf.webp';
import support from '../../../assets/pairs/care.webp';
import rest from '../../../assets/intro/topic-rest.webp';
import pen from '../../../assets/icons/pen-line.webp';

const art={work,chat,send,friend,worry,joy,calm,quiet,support,rest,trip,plans,thought};
const images=[
  [work,chat,plans,feeling],
  [[send,work,thought],[chat,thought,friend],[thought,plans,work],[friend,feeling,trip],[thought,plans,chat]],
  [trip,cup,plans,quiet],
];

export function illustrations(question,index,first) {
  const previous = index===1 ? images[1][first] ?? images[1][4] : images[index];
  return [...question.choices.map((option,i)=>art[option[2]] ?? previous?.[i]),pen];
}
