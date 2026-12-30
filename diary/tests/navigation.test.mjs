import test from 'node:test';
import assert from 'node:assert/strict';
import { opensDayDraft, profileSection, readDeepLink, readStandLink, tabTarget } from '../src/navigation/routes.js';

test('Отдельная вкладка отчётов доступна в обеих сборках, прежние ссылки и период сохраняются', () => {
  for (const search of ['?tab=reports', '?tab=reports&section=compatibility', '?tab=profile&section=reports',
    '?tab=reports&report=24', '?tab=reports&section=career']) {
    assert.equal(readStandLink(search).tab, 'reports');
    assert.equal(readDeepLink(search).tab, 'reports');
  }
  assert.equal(readStandLink('?tab=reports&report=24').report, '24');
  assert.equal(readStandLink('').tab, 'profile');
  assert.equal(readStandLink('?tab=profile&page=portrait').page, 'portrait');
  const weekly = { tab: 'profile', section: 'reports', period: 'week', type: 'energy' };
  assert.deepEqual(tabTarget(weekly), { ...weekly, tab: 'reports' });
  assert.equal(tabTarget({ tab: 'profile', page: 'admin', section: 'reports' }).tab, 'profile');
});

test('Макет открывает прежние ссылки на друзей и задания из бонусов в списке друзей внутри отчётов', () => {
  for (const search of ['?tab=profile&page=friends', '?tab=profile&section=friends',
    '?tab=profile&section=compatibility', '?tab=reports&page=friends', '?tab=reports&section=friends']) {
    const link = readStandLink(search);
    assert.equal(link.tab, 'reports');
    assert.equal(link.openFriends, true);
    assert.equal(link.page, null);
    assert.equal(link.id, 0);
  }
  const bonus = { tab: 'profile', section: 'compatibility' };
  assert.deepEqual(tabTarget(bonus), { ...bonus, tab: 'reports', openFriends: true });
  assert.equal(readStandLink('?tab=profile&page=friends').section, 'compatibility');
});

test('Прямая ссылка на совместимость в отчётах макета открывает пару без списка друзей', () => {
  const pair = { tab: 'reports', section: 'compatibility' };
  assert.deepEqual(tabTarget(pair), pair);
  assert.deepEqual(readStandLink('?tab=reports&section=compatibility'), { ...pair, id: 0, page: null, report: null });
  assert.equal(readStandLink('?tab=reports').openFriends, undefined);
  assert.equal(readStandLink('?tab=profile&page=bonuses&section=compatibility').tab, 'profile');
});

test('Обычный запуск открывает тесты, напоминание — дневник', () => {
  for (const search of ['', '?source=app', '?tab=tests', '?tab=unknown']) {
    assert.equal(readDeepLink(search).tab, 'tests');
  }
  assert.equal(readDeepLink('?tab=diary').tab, 'diary');
  assert.equal(readDeepLink('', 'billing').page, 'billing');
  assert.equal(readDeepLink('?page=billing').page, 'billing');
});

test('Возврат после покупки и ссылка получателя открывают разные экраны подарков', () => {
  assert.equal(readDeepLink('', 'gifts').page, 'gifts');
  assert.equal(readDeepLink('?page=gifts').page, 'gifts');
  assert.equal(readDeepLink('', 'gift_a-b_C').page, 'gift');
  assert.equal(readDeepLink('?startapp=gift_fake').page, null);
  assert.equal(readDeepLink('', 'friend_5').page, null);
});

test('«Я» открывается на главном экране, туда же возвращаемся из баланса и бонусов', () => {
  for (const search of ['?tab=profile', '?tab=profile&page=bonuses', '?tab=profile&page=billing', '?tab=profile&section=unknown']) {
    const link = readDeepLink(search);
    assert.equal(link.tab, 'profile');
    assert.equal(profileSection(link), null);
  }
});

test('Вкладка «Я» распознаёт разделы отчётов, друзей и настроек', () => {
  for (const section of ['reports', 'compatibility', 'settings']) {
    assert.equal(profileSection({ section }), section);
  }
});

test('Прямые ссылки открывают отчёты, группу, готовый отчёт или портрет', () => {
  for (const search of ['?tab=profile&section=reports', '?tab=reports', '?tab=reports&section=general', '?tab=reports&section=career',
    '?tab=reports&report=12', '?tab=profile&page=portrait']) {
    const link = readDeepLink(search);
    assert.equal(link.tab, link.page === 'portrait' ? 'profile' : 'reports');
    assert.equal(profileSection(link), 'reports');
  }
  assert.equal(readDeepLink('?tab=reports&report=12').report, '12');
  assert.equal(readDeepLink('?tab=reports&section=career').section, 'career');
  assert.equal(readDeepLink('?tab=profile&page=portrait').page, 'portrait');
});

test('Ссылки на друзей из обеих прежних вкладок открывают совместимость', () => {
  for (const search of ['?tab=profile&page=friends', '?tab=reports&section=compatibility', '?tab=profile&section=compatibility']) {
    const link = readDeepLink(search);
    assert.equal(link.tab, 'reports');
    assert.equal(profileSection(link), 'compatibility');
    assert.equal(link.page, null);
  }
});

test('Ссылки на настройки не теряют вложенную страницу или раздел админ-панели', () => {
  for (const page of ['install', 'contacts', 'referral', 'offer', 'admin']) {
    const link = readDeepLink(`?tab=profile&page=${page}`);
    assert.equal(profileSection(link), 'settings');
    assert.equal(link.page, page);
  }
  const link = readDeepLink('?tab=profile&page=admin&section=monitoring');
  assert.equal(profileSection(link), 'settings');
  assert.equal(link.section, 'monitoring');
});

test('Текст игры открывается в обычном дневнике, а вопросы тестов, карт и знакомства сохраняют свой сценарий', () => {
  const request = { tab:'diary', date:'2026-12-30', compose:true, freshDraft:true };
  assert.equal(opensDayDraft(tabTarget(request)), true);
  assert.equal(opensDayDraft(null), false);
  for (const patch of [{tab:'tests'}, {compose:false}, {freshDraft:false}, {question:'Что запомнилось?'},
    {focus:{test_id:2}}, {card:'day'}, {guided:true}]) {
    assert.equal(opensDayDraft({...request, ...patch}), false);
  }
});
