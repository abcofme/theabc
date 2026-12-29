export function decksFor(decks,role) {
  if (role!=='partner' && role!=='friend') return [];
  return [...decks.filter(d=>d.audience===role), ...decks.filter(d=>d.audience==='both')];
}

export function startIndex(answers) {
  const waiting=answers.findIndex(a=>a.waiting);
  if (waiting>=0) return waiting;
  const next=answers.findIndex(a=>!a.mine);
  if (next>=0) return next;
  const pending=answers.findIndex(a=>!a.other);
  return pending>=0?pending:0;
}

export function tally(answers) {
  return answers.reduce((sum,a)=>({
    mine:sum.mine+Number(Boolean(a.mine)),
    other:sum.other+Number(a.waiting || Boolean(a.other)),
    opened:sum.opened+Number(Boolean(a.mine && a.other)),
  }),{mine:0,other:0,opened:0});
}

export function exampleAnswers(strings,mine=[]) {
  return strings.map((text,i)=>({mine:mine[i]||null,other:mine[i]?text:null,waiting:!mine[i]}));
}

export function deckPath(link,role,deck) {
  return '/api/pair-cards/'+link+'/decks/'+deck+'?role='+role;
}
