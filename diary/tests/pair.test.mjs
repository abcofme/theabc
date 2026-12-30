import test from 'node:test';
import assert from 'node:assert/strict';
import { invitationsPath, inviteUrl, choiceFor, pairedPerson } from '../src/features/reports/compat/selection.js';

import { cardDecks } from '../src/features/reports/compat/cardDecks.js';
import { deckPath, decksFor, startIndex, tally } from '../src/features/reports/compat/cardProgress.js';

test('Приглашение ведёт в отчёты своей сборки, код ссылки не передаётся серверу при загрузке страницы', () => {
  const url = new URL(inviteUrl('https://abcofme.ru', 'demo_token'));
  assert.equal(invitationsPath, '/api/invitations');
  assert.equal(url.pathname, '/');
  assert.equal(new URL(inviteUrl('https://abcofme.ru', 'demo_token', '/test/')).pathname, '/test/');
  assert.equal(url.search, '?tab=reports');
  assert.equal(url.hash, '#invite=demo_token');
});

test('Пустой слот и сохранённый в старой версии пример не создают пару', () => {
  const legacy = { id: 'example', demoRole: 'partner' };
  assert.equal(choiceFor(null), null);
  assert.equal(choiceFor(legacy), null);
  assert.equal(pairedPerson([], legacy), null);
  assert.equal(pairedPerson([{id:1,friendship_id:4}], legacy), null);
  assert.equal(pairedPerson([{id:1}], {id:1}), null);
});

test('Выбор не подменяется готовым отчётом и не переживает удаление связи', () => {
  const friends = [{id:-10,friendship_id:2},{id:-11,friendship_id:3,has_compatibility:true}];
  const saved = choiceFor(friends[0]);
  assert.equal(pairedPerson(friends, saved), friends[0]);
  assert.equal(pairedPerson(friends, null), null);
  assert.equal(pairedPerson(friends.slice(1), saved), null);
  assert.equal(pairedPerson([{id:-10,friendship_id:6}],saved),null);
  assert.deepEqual(saved,{id:-10,link:2});
});

test('Каждый набор состоит из 20 разных вопросов', () => {
  const decks = role => decksFor(cardDecks,role).map(d=>d.id);
  const shared = ['memories','dreams','everyday'];
  assert.deepEqual(decks('friend'),['friendship','adventures',...shared]);
  assert.deepEqual(decks('partner'),['care','future','trust',...shared]);
  assert.deepEqual(decks(null),[]);
  assert.equal(cardDecks.length,8);
  assert.equal(new Set(cardDecks.flatMap(d=>d.questions)).size,160);
  for(const d of cardDecks){
    assert.equal(d.questions.length,20);
    assert.ok(d.questions.every(question => question.trim()));
  }
  assert.equal(deckPath(7,'partner','care'),'/api/pair-cards/7/decks/care?role=partner');
});

test('Открывается только текущий ответ. Сначала предлагаем вопросы, на которые уже ответил второй человек', () => {
  const a = [
    { mine:'Первый', other:null, waiting:false },
    { mine:'Второй', other:'Другой ответ', waiting:false },
    { mine:null, other:null, waiting:false },
    { mine:null, other:null, waiting:true },
  ];
  assert.deepEqual(tally(a),{mine:2,other:2,opened:1});
  assert.equal(startIndex(a),3);
  a[3] = { mine:'Ещё один', other:'Вместе', waiting:false };
  assert.equal(startIndex(a),2);
  assert.equal(startIndex([a[1],a[0]]),1);
  assert.equal(startIndex([a[3],a[1]]),0);
});
