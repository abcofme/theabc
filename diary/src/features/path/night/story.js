// Each option says exactly what will go into the entry. Free text is kept verbatim.
const first = [
  ['Работа','Перед сном думаю о работе.'],
  ['Разговор','Снова прокручиваю в голове разговор.'],
  ['Планы','Думаю о том, что предстоит завтра.'],
  ['Что-то хорошее','Вспоминаю приятный момент дня.'],
];

const later = [
  [['Переписку','До утра отложу переписку.'],['Задачи','К задачам вернусь завтра.'],['Решение','Мне не нужно решать всё сегодня.']],
  [['Свой ответ','Отвечу завтра.'],['Разбор слов','До утра оставлю попытки понять каждое слово.'],['Продолжение','Продолжу разговор завтра.']],
  [['Выбор','Дам себе время на выбор до завтра.'],['Список дел','Утром решу, что сделать в первую очередь.'],['Подготовку','Остальное можно подготовить завтра.']],
  [['Людей рядом','Хочу запомнить, кто был рядом.'],['Ощущение','Хочу запомнить это ощущение.'],['Место','Хочу запомнить это место.']],
];
const any = [
  ['Решение','Решение может подождать до утра.'],['Дела','Дела подождут до завтра.'],['Разговор','К разговору вернусь утром.'],
];

export function promptFor(index, firstChoice) {
  if(index===0) return {title:'О чём сейчас думаешь?', choices:first};
  if(index===1) return {
    title:firstChoice===3 ? 'Что хочется запомнить?' : 'Что может подождать до утра?',
    choices:later[firstChoice] ?? any,
  };
  return {title:'С чего начнёшь утро?', choices:[
    ['С прогулки','Утром начну с прогулки.'],
    ['С завтрака','Утром спокойно позавтракаю.'],
    ['С одного дела','Утром выберу одно важное дело.'],
    ['С тишины','Утром оставлю себе немного тишины.'],
  ]};
}

export function nightStory(answers) {
  return answers.map(a=>a.text.trim()).filter(Boolean).join('\n');
}

export function selectAnswer(answers,index,choice,own='') {
  const options=promptFor(index,answers[0]?.choice).choices;
  const text=choice===-1 ? own.trim() : options[choice]?.[1];
  if(!text || index<0 || index>2 || index>answers.length) return answers;
  const next=answers.slice();
  next[index]={choice,text};
  // Keep the later sentences when editing the opening. The second answer
  // still exists, but its index no longer refers to the same set of options.
  if(!index && next[1] && answers[0].choice!==choice) next[1]={...next[1],choice:-1};
  return next;
}
