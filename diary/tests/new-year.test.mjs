import test from 'node:test';
import assert from 'node:assert/strict';
import { inviteFriend, opensTreePreview, treeMode } from '../src/features/newYear/invite.js';

const link = 'https://t.me/example?startapp=tree2027_preview';
const tree = { toy: 'snowman', link, invitation: 'Приглашаю на ёлку! 🎄' };

test('Кнопка бота и приглашение друга открывают один экран, обычный вход не меняется', () => {
  assert.ok(opensTreePreview('?page=tree2027_preview'));
  assert.ok(opensTreePreview('', new URL(link).searchParams.get('startapp')));
  assert.ok(opensTreePreview('?tgWebAppStartParam=tree2027_preview'));
  assert.equal(opensTreePreview('?tab=tests'), false);
  assert.equal(opensTreePreview('', 'tree2027_preview_123'), false);
  assert.equal(opensTreePreview('?page=tree2027_preview', 'gift_example'), false);
});

test('Карточку отправляет сам пользователь. Отмена не открывает вторую отправку', async () => {
  for (const confirmed of [false, true]) {
    const webApp = {
      isVersionAtLeast: v => v === '8.0',
      shareMessage: (id, done) => {
        assert.equal(id, 'prepared');
        done(confirmed);
      },
      openTelegramLink: () => assert.fail('Второй запрос отправки'),
    };
    const result = await inviteFriend(webApp, tree, async () => ({ prepared_id: 'prepared' }));
    assert.equal(result, confirmed ? 'sent' : 'cancelled');
  }
});

test('Старая версия Telegram и недоступная карточка используют общую ссылку без данных владельца', async () => {
  for (const native of [true, false]) {
    let url;
    const webApp = {
      isVersionAtLeast: () => native,
      shareMessage: () => assert.fail('Не удалось подготовить карточку'),
      openTelegramLink: target => { url = new URL(target); },
    };
    let requested = false;
    await inviteFriend(webApp, tree, async () => { requested = true; throw Error('offline'); });
    assert.equal(requested, native);
    assert.equal(url.origin + url.pathname, 'https://t.me/share/url');
    assert.deepEqual(Object.fromEntries(url.searchParams), { url: link, text: tree.invitation });
    assert.ok(!url.href.includes('snowman'));
  }
});

test('Рассылка и приглашение ведут на настоящую ёлку, пробы остаются отдельно', () => {
  assert.equal(treeMode('?page=tree2027'), '2027');
  assert.equal(treeMode('', 'tree2027'), '2027');
  assert.equal(treeMode('?page=tree2027_preview'), 'preview');
  assert.equal(treeMode('', 'tree2027_preview'), 'preview');
  assert.equal(treeMode('?page=tree2027_fake'), null);
});
