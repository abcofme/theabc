// A route is a list of choice IDs. The question and the displayed words are
// reconstructed from the route, both while playing and when reopening a saved heart.
const stand = import.meta.env?.BASE_URL === '/test/';
export const stages = ['Событие', 'Мысль', 'Чувство', 'Что важно', 'Решение', ...(stand ? [] : ['Сейчас'])];
const topics = {
  talk: ['Разговор', 'С кем был этот разговор?', [
    ['close','С близким человеком','с близким человеком'], ['friend','С другом','с другом'],
    ['colleague','С коллегой','с коллегой'], ['lead','С руководителем','с руководителем'],
    ['stranger','С незнакомцем','с незнакомцем'], ['other','С кем-то ещё',''],
  ]],
  chat: ['Переписка', 'В каком чате это было?', [
    ['pair','В личном чате','в личном чате'], ['family','В семейном чате','в семейном чате'],
    ['work','В рабочем чате','в рабочем чате'], ['group','В компании друзей','в чате друзей'],
    ['other','В другом чате',''],
  ]],
  task: ['Дела и учёба', 'О каком деле ты сейчас думаешь?', [
    ['work','О работе','на работе'], ['study','Об учёбе','на учёбе'],
    ['home','О домашних делах','дома'], ['own','О своём проекте','в твоём проекте'],
    ['other','О другом деле',''],
  ]],
  news: ['Новость', 'Чего касалась новость?', [
    ['me','Меня','о тебе'], ['people','Близких','о близких'],
    ['future','Моих планов','о планах'], ['money','Денег','о деньгах'],
    ['work','Работы','о работе'], ['other','Другого',''],
  ]],
  alone: ['Время для себя', 'Что это был за момент?', [
    ['rest','Отдых','во время отдыха'], ['hobby','Любимое дело','за любимым делом'],
    ['walk','Прогулка','на прогулке'], ['alone','Наедине с собой','наедине с собой'],
    ['road','В дороге','в дороге'], ['other','Другой момент',''],
  ]],
  other: ['Другой момент', 'Когда сегодня это случилось?', [
    ['morning','Утром','утром'], ['day','Днём','днём'], ['evening','Вечером','вечером'],
    ['night','Ночью','ночью'], ['all','Весь день','за день'], ['other','Трудно сказать',''],
  ]],
};

const moments = {
  talk: ['Что запомнилось из разговора', [
    ['cut','Меня перебили'], ['support','Меня поддержали'], ['judge','Меня критиковали'],
    ['conflict','Мы поспорили'], ['bond','Мы стали ближе'], ['other','Что-то ещё'],
  ]],
  chat: ['Что случилось', [
    ['silent','Мне не ответили'], ['short','Ответили коротко'], ['support','Меня поддержали'],
    ['conflict','Возник спор'], ['happy','Написали приятное'], ['other','Что-то ещё'],
  ]],
  task: ['Что произошло', [
    ['done','Всё получилось'], ['wrong','Что-то пошло не так'], ['over','Слишком много дел'],
    ['judge','Мне сделали замечание'], ['wait','Жду результата'], ['other','Что-то ещё'],
  ]],
  news: ['Что изменилось после новости', [
    ['chance','Появился шанс'], ['plans','Планы сорвались'], ['wait','Нужно ждать'],
    ['relief','Всё прояснилось'], ['happy','Есть повод для радости'], ['other','Что-то ещё'],
  ]],
  alone: ['Что тебе запомнилось', [
    ['calm','Удалось выдохнуть'], ['alone','Стало одиноко'], ['over','Дела не отпускали'],
    ['inspire','Появилась идея'], ['happy','Было приятно'], ['other','Что-то ещё'],
  ]],
  other: ['Что осталось в памяти', [
    ['plans','Всё изменилось'], ['happy','Приятный момент'], ['wrong','Неудача'],
    ['wait','Неопределённость'], ['over','Много всего сразу'], ['other','Держу в уме'],
  ]],
};

// The last two columns point to relevant wishes and feelings, not conclusions.
// The player can always choose a different answer. A question about evidence
// appears only for interpretations, never for a feeling or an explicit wish.
const thoughts = {
  cut: ['Когда тебя перебили, что мелькнуло в голове?', [
    ['Меня не слышат','voice','hurt',true], ['Я хочу закончить мысль','voice','anger'],
    ['Им неинтересно','respect','sad',true], ['Возможно, спешат','clear','mixed',true],
  ]],
  silent: ['Какая мысль пришла, пока ответа не было?', [
    ['Меня игнорируют','respect','hurt',true], ['Вдруг что-то случилось?','clear','worry',true],
    ['Наверное, нет времени','wait','calm',true], ['Хочется скорее узнать ответ','clear','worry'],
  ]],
  short: ['Как тебе тогда прочитался короткий ответ?', [
    ['На меня сердятся','bond','worry',true], ['Всё понятно','clear','calm'],
    ['У человека мало времени','wait','calm',true], ['Мой вопрос остался без ответа','voice','hurt'],
  ]],
  judge: ['Что пришло в голову после замечания?', [
    ['Со мной несправедливы','respect','anger'], ['Вдруг я всех подвожу?','support','shame',true],
    ['Теперь понятно, что менять','clear','calm'], ['Хочется объяснить свою сторону','voice','hurt'],
  ]],
  conflict: ['Какая мысль крутилась после спора?', [
    ['Меня не поняли','voice','hurt',true], ['Можно было сказать иначе','bond','regret'],
    ['Для меня это важно','respect','anger'], ['Надо немного остыть','rest','tired'],
  ]],
  support: ['Что первым пришло в голову, когда тебя поддержали?', [
    ['Можно на кого-то опереться','support','calm'], ['Меня понимают','bond','joy'],
    ['Как вовремя!','thanks','joy'], ['Мне неловко просить','space','shame'],
  ]],
  bond: ['Что сделало разговор таким близким?', [
    ['Можно быть собой','bond','calm'], ['Мы друг друга поняли','voice','joy'],
    ['Мне доверяют','thanks','joy'], ['Как же мне этого не хватало','repeat','sad'],
  ]],
  done: ['Какая мысль была первой, когда получилось?', [
    ['У меня вышло!','pride','proud'], ['Наконец можно выдохнуть','rest','calm'],
    ['Хочется кому-то показать','share','joy'], ['А вдруг это просто удача?','support','worry'],
  ]],
  wrong: ['Что первым пришло в голову, когда не получилось?', [
    ['Я не справляюсь','support','shame'], ['Попробую иначе','plan','hope'],
    ['Что обо мне подумают?','respect','worry',true], ['Столько сил ушло','rest','sad'],
  ]],
  over: ['Какая мысль звучала громче других?', [
    ['Я не успеваю','plan','worry'], ['Всё на мне','help','tired'],
    ['Мне нужна передышка','rest','tired'], ['От меня ждут слишком многого','space','anger',true],
  ]],
  wait: ['О чём больше всего думаешь в ожидании?', [
    ['Вдруг не получится?','support','worry'], ['Когда станет ясно?','clear','worry'],
    ['Хочется что-то сделать','plan','hope'], ['Сейчас это не в моей власти','wait','calm'],
  ]],
  chance: ['Какая мысль появилась вместе с этой возможностью?', [
    ['Хочу попробовать','plan','hope'], ['А если не справлюсь?','support','worry'],
    ['Как же я этого жду!','share','joy'], ['Мне нужно время','wait','mixed'],
  ]],
  plans: ['Что пришло в голову, когда планы изменились?', [
    ['А что теперь делать?','plan','worry'], ['Мне жаль, что так вышло','support','sad'],
    ['Это несправедливо','respect','anger'], ['Появилось время для себя','rest','calm'],
  ]],
  relief: ['Когда всё прояснилось, что было в мыслях?', [
    ['Можно выдохнуть','rest','calm'], ['Теперь я знаю, что делать','plan','hope'],
    ['Хочу рассказать своим','share','joy'], ['Нужно время это принять','wait','mixed'],
  ]],
  happy: ['Что подумалось в тот приятный момент?', [
    ['Хочу это запомнить','keep','joy'], ['Вот бы так почаще','repeat','joy'],
    ['Как хорошо, что это случилось','thanks','calm'], ['Хочу с кем-то поделиться','share','joy'],
  ]],
  calm: ['Что пришло в голову в эту паузу?', [
    ['Мне давно этого не хватало','rest','tired'], ['Хорошо без спешки','repeat','calm'],
    ['Хочу это запомнить','keep','joy'], ['Не надо ничего решать','space','calm'],
  ]],
  alone: ['С какой мыслью пришло одиночество?', [
    ['Хочется к своим','bond','sad'], ['Обо мне забыли','support','hurt',true],
    ['Мне некому рассказать','voice','sad'], ['Мне нужно побыть наедине','space','mixed'],
  ]],
  inspire: ['Какая мысль возникла вслед за идеей?', [
    ['Хочу попробовать','plan','hope'], ['Боюсь забыть','keep','worry'],
    ['Надо кому-то рассказать','share','joy'], ['У меня может получиться','pride','proud'],
  ]],
  other: ['Удержи этот момент в памяти. Какая мысль ближе?', [
    ['Хочу, чтобы это повторилось','repeat','joy'], ['Мне это не подходит','space','anger'],
    ['Что будет дальше?','clear','worry'], ['Мне чего-то не хватает','support','sad'],
  ]],
};

const feelings = {
  hurt:['Обида','обида','voice','respect'], anger:['Злость','злость','space','respect'],
  sad:['Грусть','грусть','bond','support'], tired:['Усталость','усталость','rest','help'],
  shame:['Неловкость','неловкость','support','space'], worry:['Тревога','тревога','clear','support'],
  calm:['Спокойствие','спокойствие','rest','keep'], joy:['Радость','радость','share','repeat'],
  proud:['Гордость','гордость','pride','share'], hope:['Интерес','интерес','plan','repeat'],
  regret:['Сожаление','сожаление','bond','voice'], mixed:['Всё смешалось','это чувство','wait','clear'],
};

const wishes = {
  voice:['Чтобы меня услышали','Как хотелось бы донести свою мысль?',[
    '«Дай мне, пожалуйста, закончить»','«Можно я поясню, что имею в виду?»','Вернуться к разговору позже']],
  respect:['Уважения','Как тебе хотелось бы обозначить границу?',[
    '«Со мной так не стоит»','«Давай обсудим это наедине»','Взять паузу в общении']],
  clear:['Ясности','Что поможет прояснить ситуацию?',[
    'Задать один прямой вопрос','Отделить известное от догадок','Уточнить, когда будет ответ']],
  rest:['Передышки','Какая пауза тебе сейчас по силам?',[
    'Десять минут без телефона','Закрыть одно дело до завтра','Пройтись без спешки']],
  space:['Свободы выбора','Как распорядиться своим временем?',[
    'Сказать «Мне надо подумать»','Отказаться от лишнего','Выбрать время для себя']],
  help:['Разделить нагрузку','Что можно сделать с этой нагрузкой?',[
    'Попросить помочь с одним делом','Передвинуть срок','Выбрать одно главное дело']],
  plan:['Понять следующий шаг','С чего хочется начать?',[
    'Выделить первые пять минут','Спросить у того, кто знает','Наметить один посильный шаг']],
  bond:['Близости','Как хочется побыть с близким человеком?',[
    'Предложить увидеться','Написать «Думаю о тебе»','Позвать на прогулку']],
  support:['Поддержки','Какая поддержка подошла бы сейчас?',[
    'Попросить просто выслушать','Побыть рядом с близким','Напомнить себе, что уже удалось']],
  wait:['Времени','Как обойтись с ожиданием?',[
    'Дать себе время до утра','Решить, когда вернусь к этому','Пока заняться своим делом']],
  thanks:['Поблагодарить','Как выразить благодарность?',[
    'Сказать, что именно помогло','Отправить тёплое сообщение','Поблагодарить при встрече']],
  repeat:['Повторить момент','Как вернуть частичку этого дня?',[
    'Оставить время на это завтра','Позвать того же человека','Повторить одну приятную деталь']],
  share:['Поделиться','Как хочется разделить этот момент?',[
    'Рассказать при встрече','Послать голосовое близкому','Поделиться фотографией']],
  keep:['Запомнить','Что хочется унести с собой?',[
    'Удержать в памяти одну деталь','Сохранить фото','Вспомнить этот момент перед сном']],
  pride:['Признать свой вклад','Что хочется отметить в этом успехе?',[
    'Сколько сил на это ушло','Чему удалось научиться','Что получилось по-своему']],
  unknown:['Пока не знаю','Что хочется сделать прямо сейчас?',[
    'Дать себе время','Поделиться с близким','Посидеть в тишине']],
};
const colors = { joy:'#ffba32', proud:stand?'#ffcd70':'#eca1ff', hope:'#75efb3', calm:'#70e4d7', anger:'#ff7457', hurt:stand?'#ff907c':'#d29bff', sad:'#77baff', worry:'#ffad72', tired:'#9cb8ff', shame:'#ff96b9', regret:stand?'#ffa694':'#e2a8eb' };
const distinct = items=>[...new Set(items)];
const options = rows=>rows.map(([id,label])=>({id,label}));
const labels = items=>items.map((label,i)=>({id:String(i),label}));
const unsure = {id:'unknown',label:'Пока не знаю'};
const levels = ['Едва заметно','Слабо','Заметно','Сильно','Очень сильно'];

function next(a, withScores) {
  function ask(id,stage,title,question,choices,more=[]) {
    return { id, stage, title, question, choices, more };
  }
  if (!a.topic) return ask('topic',0,'Событие','Какой момент сегодняшнего дня хочется разобрать?',
    options(Object.entries(topics).map(([id,[label]])=>[id,label])));
  const [,where,places]=topics[a.topic];
  if (!a.place) return ask('place',0,'Контекст',where,options(places));
  const place=places.find(([id])=>id===a.place)[2];
  const [detail,events]=moments[a.topic];
  if (!a.event) return ask('event',0,'Момент',[detail,place].filter(Boolean).join(' ')+'?',
    options(stand ? events.map(item=>item[0]==='other' ? ['other','Своими словами'] : item) : events));
  const [question,ideas]=thoughts[a.event];
  if (!a.thought) return ask('thought',1,'Первая мысль',question,
    [...labels(ideas.map(([text])=>'«'+text+'»')), {id:'own',label:'Своя мысль'},{id:'none',label:'Не помню'}]);
  const [,wish,feeling,check]=ideas[a.thought] || [];
  if (check && !a.evidence) {
    const clue = a.event==='silent' ? 'Ответа пока нет. Что подсказывает тебе причину?' :
      a.event==='short' ? 'Кроме длины сообщения, что подсказывает тебе это?' : 'На чём основана эта мысль?';
    return ask('evidence',1,'Основание',clue,options([
      ['said','Мне прямо сказали'],['saw','По другим поступкам'],['guess','Это догадка'],['unknown','Пока не знаю'],
    ]));
  }
  if (!a.feel) {
    const all=distinct([feeling,...ideas.map(row=>row[2]),'joy','worry','sad','calm',...Object.keys(feelings)].filter(id=>id && id!=='mixed'));
    const choice=id=>({id,label:feelings[id][0],color:colors[id]});
    const feelingQuestion = a.evidence==='guess' ? 'Какое чувство вызвала эта догадка?' :
      'Какое чувство тогда было сильнее всего?';
    return ask('feel',2,'Чувство',feelingQuestion,[...all.slice(0,5).map(choice),choice('mixed')],all.slice(5).map(choice));
  }
  if (a.feel==='mixed' && !a.sense) return ask('sense',2,'Ощущение','Если пока не называть чувство, что было заметнее?',options([
    ['tension','Напряжение'], ['light','Лёгкость'], ['heavy','Тяжесть'], ['unknown','Сложно различить'],
  ]));
  const name=({tension:'напряжение',light:'лёгкость',heavy:'тяжесть'})[a.sense] || feelings[a.feel][1];
  function scale(id,prompt) {
    return {...ask(id,id==='then'?2:5,id==='then'?'Тогда':'Сейчас',prompt,[
      ...(id==='now'?[{id:'0',label:'Уже не ощущаю'}]:[]),
      ...levels.map((text,i)=>({id:String(i+1),label:(i+1)+' из 5 · '+text})),unsure,
    ]),meter:true};
  }
  if (withScores && !a.then && a.sense!=='unknown') return scale('then','Насколько сильным было это чувство?');
  if (!a.wish) {
    const pool=distinct([wish,...feelings[a.feel].slice(2),...ideas.map(row=>row[1]),'support','rest',...Object.keys(wishes)].filter(id=>id && id!=='unknown'));
    const choice=id=>({id,label:wishes[id][0]});
    const prompts={
      silent:'Чего хотелось больше всего, пока ответа не было?',
      short:'Чего тебе хотелось от собеседника в переписке?',
      cut:'Когда тебя перебили, что было для тебя важнее всего?',
      over:'Когда всё навалилось, чего тебе не хватало?',
      done:'Когда получилось, чего захотелось больше всего?',
      support:'Когда тебя поддержали, чего хотелось ещё?',
      bond:'Чего хотелось после этого разговора?',
      judge:'Когда прозвучало замечание, чего тебе хотелось?',
      plans:'Чего хотелось, когда всё изменилось?',
      conflict:'Чего больше всего хотелось в том споре?',
      calm:'Чего захотелось в эту паузу?',
      alone:'Чего тебе тогда не хватало?',
      chance:'Чего хотелось, когда появился этот шанс?',
    };
    const prompt=prompts[a.event] || (a.feel==='joy'?'Чего хотелось в этот момент радости?':'Чего тогда хотелось больше всего?');
    return ask('wish',3,'Мне хотелось',prompt,[...pool.slice(0,5).map(choice),unsure],pool.slice(5).map(choice));
  }
  if (!a.action) {
    const [,prompt,steps]=wishes[a.wish];
    const specific = a.event==='silent' && a.wish==='clear' ? [
      '«Скажи, когда сможешь ответить?»','«Моё сообщение дошло?»','Подождать до завтра',
    ] : steps;
    return ask('action',4,'Мой выбор',a.event==='silent' && a.wish==='clear'?'Как хочется поступить с сообщением?':prompt,
      [...labels(specific),{id:'pause',label:'Пока ничего не делать'}]);
  }
  if (withScores && !a.now && a.then && a.then!=='unknown') return scale('now','А сейчас насколько сильно ощущается '+name+'?');
  return null;
}

function readRoute(route, withScores) {
  const answers={}, rows=[];
  let step=next(answers, withScores);
  for (const id of route) {
    if (!step || typeof id!=='string') return null;
    const picked=step.choices.concat(step.more).find(c=>c.id===id);
    if (!picked) return null;
    answers[step.id]=id;
    rows.push({key:step.id,title:step.title,stage:step.stage,label:picked.label});
    step=next(answers, withScores);
  }
  return { answers, rows, step, color:colors[answers.feel] || '#ffce67' };
}

// Сохранённые ранее маршруты остаются в хранилище как есть. Для показа
// фонарика или узора на стенде пропускаем оба старых вопроса о баллах.
export function inspectMoment(route, { withoutScores = stand } = {}) {
  const state = readRoute(route, !withoutScores);
  if (state || !withoutScores) return state;
  const previous = readRoute(route, true);
  if (!previous || previous.step) return null;
  const shortened = route.filter((_, i) => !['then', 'now'].includes(previous.rows[i].key));
  return { ...readRoute(shortened, false), shortened };
}
