import assert from 'node:assert/strict';
import test from 'node:test';
import { holdVerticalSwipes } from '../src/features/path/yarn/telegramSwipes.js';

function telegram(enabled = true) {
  return {
    events: [],
    isVersionAtLeast: version => version === '7.7',
    isVerticalSwipesEnabled: enabled,
    disableVerticalSwipes() { this.isVerticalSwipesEnabled = false; this.events.push(false); },
    enableVerticalSwipes() { this.isVerticalSwipesEnabled = true; this.events.push(true); },
  };
}

test('Клубок отключает сворачивание до касания и возвращает его при каждом выходе', () => {
  const app = telegram();
  for (let i = 0; i < 2; i++) {
    const leave = holdVerticalSwipes(app);
    assert.equal(app.isVerticalSwipesEnabled, false);
    leave();
    assert.equal(app.isVerticalSwipesEnabled, true);
  }
  assert.deepEqual(app.events, [false, true, false, true]);
});

test('Если свайпы уже отключены, игра не включает их при выходе', () => {
  const app = telegram(false);
  assert.equal(holdVerticalSwipes(app), undefined);
  assert.deepEqual(app.events, []);
});

test('В браузере и старых клиентах игра работает без управления свайпами', () => {
  const legacy = { ...telegram(), isVersionAtLeast: () => false };
  for (const app of [undefined, {}, legacy, { ...telegram(), enableVerticalSwipes: undefined }]) {
    assert.equal(holdVerticalSwipes(app), undefined);
  }
  assert.deepEqual(legacy.events, []);
});
