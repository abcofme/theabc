import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMoment } from '../src/features/path/yarn/questions.js';
import { diaryText } from '../src/features/path/yarn/diaryText.js';

function read(route) {
  const moment = inspectMoment(route, { withoutScores: true });
  assert.ok(moment, route.join(' → '));
  return moment;
}

const chat = ['chat', 'pair', 'silent', '0', 'guess', 'hurt', 'clear', '1'];

test('из события получается черновик, догадка остаётся мыслью, а шаг — возможностью', () => {
  const text = diaryText(read(chat));
  assert.equal(text, 'В личном чате мне не ответили. Первая мысль — «Меня игнорируют». Это моя догадка.\n\n' +
    'Мне было обидно. Хотелось ясности. Могу спросить «Моё сообщение дошло?»');
  assert.equal(diaryText(read(chat), 'прошлый ответ'), text);
});

test('незаконченный разбор содержит только уже выбранные ответы', () => {
  assert.equal(diaryText(null), '');
  for (const n of [0, 1, 2]) assert.equal(diaryText(read(chat.slice(0, n))), '');
  assert.equal(diaryText(read(chat.slice(0, 3))), 'В личном чате мне не ответили.');
  assert.equal(diaryText(read(chat.slice(0, 4))), 'В личном чате мне не ответили. Первая мысль — «Меня игнорируют».');
  assert.doesNotMatch(diaryText(read(chat.slice(0, 6))), /ясности|сообщение/);
});

test('своя мысль переносится без редактирования, повторных кавычек и служебной подписи кнопки', () => {
  const moment = read(['talk', 'colleague', 'cut', 'own', 'worry', 'voice', '0']);
  const thought = '«Не успею!»\nА если у меня всё ещё есть время?';
  const text = diaryText(moment, ' ' + thought + ' ');
  assert.ok(text.includes(thought));
  assert.doesNotMatch(text, /««|Своя мысль|Я не успеваю/);
  assert.match(text, /Хотелось, чтобы меня услышали\. Могу сказать «Дай мне, пожалуйста, закончить»\.$/);
  assert.doesNotMatch(diaryText(moment, '   '), /мысль|время/);
});

test('у старого и нового сердечка одинаковый текст без оценок и игровых меток', () => {
  const withScores = ['chat', 'pair', 'silent', '0', 'guess', 'hurt', '4', 'clear', '1', '2'];
  const text = diaryText(read(chat));
  assert.equal(diaryText(read(withScores)), text);
  assert.equal(diaryText(inspectMoment(withScores, { withoutScores: false })), text);
  assert.doesNotMatch(text, /[0-9]|сердеч|клубок|звёзд|балл/i);
});

test('неизвестные ответы не добавляют конкретные эмоции, события и шаги', () => {
  const moment = read(['other', 'day', 'other', 'none', 'mixed', 'unknown', 'unknown', 'pause']);
  assert.equal(diaryText(moment), 'Хочу записать, что произошло днём. Первую мысль не помню.\n\n' +
    'Во мне всё смешалось. Трудно выделить одно ощущение. Ещё не знаю, чего мне хотелось. Пока могу ничего не делать.');
});

test('особые варианты ответа читаются как фразы, без лишних знаков', () => {
  const task = diaryText(read(['task','work','done','0','proud','pride','1']));
  assert.match(task, /^На работе всё получилось\. Первая мысль — «У меня вышло!»\n/);
  assert.match(task, /Хочу отметить, чему удалось научиться\.$/);
  const news = diaryText(read(['news','me','plans','0','mixed','heavy','rest','0']));
  assert.match(news, /^После новости обо мне планы сорвались\./);
  assert.match(news, /Особенно запомнилась тяжесть\./);
  assert.match(news, /Могу провести десять минут без телефона\.$/);
  assert.match(diaryText(read(['alone','walk','inspire','0','hope','share','1'])), /^На прогулке появилась идея\./);
});

test('любой первый момент и все доступные варианты действий дают читаемый текст', () => {
  const options = route => {
    const { choices, more } = read(route).step;
    return [...choices, ...more].map(c => [...route, c.id]);
  };
  const contexts = options([]).flatMap(options).flatMap(options);
  const actions = options(['task','study','over','1','tired']).flatMap(options);
  for (const path of [...contexts, ...actions]) {
    const text = diaryText(read(path));
    assert.match(text, /^[А-ЯЁ].+[.?!]»?$/su);
    assert.doesNotMatch(text, /undefined|null|[:;]|\.\.|Могу «|Могу сколько|Что-то ещё/);
  }
});

test('событие и мысль своими словами заменяют общие варианты только для подходящих ответов', () => {
  const personal = read(['other', 'day', 'other', 'own']);
  assert.equal(diaryText(personal, 'Получилось!', 'Закончил рисунок'), 'Закончил рисунок. Первая мысль — «Получилось!»');
  assert.equal(diaryText(read(chat), 'Лишняя мысль', 'Лишнее событие'), diaryText(read(chat)));
});
