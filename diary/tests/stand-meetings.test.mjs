import test from 'node:test';
import assert from 'node:assert/strict';
import { inviteCode, meetingTime, requestBooking, supportLink } from '../src/features/psychologist/meetingLinks.js';
import { startsJourney } from '../src/features/auth/standSession.js';
import { readStandLink } from '../src/navigation/routes.js';

const origin = 'https://test.local';
const token = 'aBC_-928'.repeat(4);
const link = supportLink(origin, token);
const testLink = supportLink(origin, token, '/test/');
test('Ссылки на встречи из двух сборок не пересекаются', () => {
  assert.equal(new URL(link).pathname, '/');
  assert.equal(inviteCode(testLink, origin), null);
  assert.equal(inviteCode(link, origin, '/test/'), null);
  assert.equal(inviteCode(testLink, origin, '/test/'), token);
});

test('Ссылка открывает клиентский раздел без знакомства. Приглашение отсутствует в запросе страницы', () => {
  const { search, hash } = new URL(link);
  assert.equal(startsJourney(search, hash), false);
  assert.equal(readStandLink(search).page, 'help');
  assert.equal(readStandLink(search).tab, 'profile');
  assert.equal(search.includes(token), false);
  assert.equal(inviteCode(link, origin), token);
});

test('Клиент отклоняет ссылки с чужого сайта, полигона или с недействительным кодом', () => {
  for (const bad of [link + '0', link.slice(0, -1), testLink, link.replace('#', '&'),
    link.replace(origin, origin + '.another.test'), 'test']) {
    assert.equal(inviteCode(bad, origin), null);
  }
});

test('Только псевдоним, код приглашения и явно переданное согласие отправляются на сервер', async () => {
  let request;
  await requestBooking((path, options) => { request = [path, options]; }, token, ' Лис ', false);
  assert.deepEqual(request, ['/api/cabinet/meetings/book', { method:'POST', body:{token, consent:false, alias:'Лис'} }]);
  assert.equal(meetingTime('2030-04-02T15:45'), '02.04.2030 · 15:45 мск');
});
