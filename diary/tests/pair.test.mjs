import test from 'node:test';
import assert from 'node:assert/strict';
import { selectedFriend, EXAMPLE, inviteUrl, choiceFor, pairedPerson } from '../src/features/reports/compat/selection.js';

import { cardDecks } from '../src/features/reports/compat/cardDecks.js';
import { anyaCards } from '../src/features/reports/compat/anyaCards.js';
import { deckPath, decksFor, exampleAnswers, startIndex, tally } from '../src/features/reports/compat/cardProgress.js';

test('Приглашение ведёт в отчёты макета, код ссылки не передаётся серверу при загрузке страницы', () => {
  const url = new URL(inviteUrl('https://abcofme.ru', 'demo_token'));
  assert.equal(url.pathname, '/test/');
  assert.equal(url.search, '?tab=reports');
  assert.equal(url.hash, '#invite=demo_token');
});

test('Пустой слот, явно выбранный пример и возврат после удаления друга', () => {
  assert.equal(selectedFriend([], null), null);
  assert.equal(selectedFriend([], EXAMPLE.id), null);
  assert.equal(selectedFriend([], EXAMPLE.id, EXAMPLE), EXAMPLE);
  assert.equal(selectedFriend([], -8), null);
});

test('Выбор не подменяется готовым отчётом и не переживает удаление связи', () => {
  const friends = [{id:-10,friendship_id:2},{id:-11,friendship_id:3,has_compatibility:true}];
  const saved = choiceFor(friends[0]);
  assert.equal(pairedPerson(friends, saved), friends[0]);
  assert.equal(pairedPerson(friends, null), null);
  assert.equal(pairedPerson(friends.slice(1), saved), null);
  assert.equal(pairedPerson([{id:-10,friendship_id:6}],saved),null);
  assert.equal(pairedPerson(friends, choiceFor(EXAMPLE),EXAMPLE),null);
  assert.equal(pairedPerson(friends, choiceFor(EXAMPLE,'partner')),null);
  assert.equal(pairedPerson(friends, choiceFor(EXAMPLE,'partner'),EXAMPLE),EXAMPLE);
});

test('Каждый набор состоит из 20 разных вопросов и примеров ответов', () => {
  const decks = role => decksFor(cardDecks,role).map(d=>d.id);
  const shared = ['memories','dreams','everyday'];
  assert.deepEqual(decks('friend'),['friendship','adventures',...shared]);
  assert.deepEqual(decks('partner'),['care','future','trust',...shared]);
  assert.deepEqual(decks(null),[]);
  assert.equal(cardDecks.length,8);
  assert.equal(new Set(cardDecks.flatMap(d=>d.questions)).size,160);
  for(const d of cardDecks){
    assert.equal(d.questions.length,20);
    assert.equal(anyaCards[d.id].length,20);
    assert.ok(anyaCards[d.id].every(a=>a.trim()));
  }
  assert.equal(deckPath(7,'partner','care'),'/api/pair-cards/7/decks/care?role=partner');
});

test('Открывается только текущий ответ. Сначала предлагаем вопросы, на которые уже ответил второй человек', () => {
  const a = exampleAnswers(anyaCards.care,{1:'Чай'});
  assert.equal(a[0].other,null);
  assert.equal(a[1].other,anyaCards.care[1]);
  assert.deepEqual(tally(a),{mine:1,other:20,opened:1});
  assert.equal(startIndex(a),0);
  a[0].waiting=false;
  assert.equal(startIndex(a),2);
  assert.equal(startIndex(exampleAnswers(anyaCards.care,anyaCards.care)),0);
});
