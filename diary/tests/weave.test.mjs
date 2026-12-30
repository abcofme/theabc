import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMoment } from '../src/features/path/yarn/questions.js';
import { pattern } from '../src/features/path/yarn/thread.js';
import { award, chapter, chapters, cordColors, puzzleSeed, seam, stitchesTo } from '../src/features/path/yarn/weave.js';

const stories = [
  ['chat', 'pair', 'silent', '0', 'guess', 'mixed', 'tension', 'clear', '1'],
  ['task', 'work', 'done', '0', 'proud', 'pride', '1'],
  ['other', 'day', 'other', 'none', 'mixed', 'unknown', 'unknown', 'pause'],
];

test('Длинная и короткие ветки разбора открывают по шесть глав, уточнения остаются в текущей главе', () => {
  assert.equal(chapters.length, 6);
  for (const [index, story] of stories.entries()) {
    const sequence = story.map((_, i) => chapter(inspectMoment(story.slice(0, i)).step));
    assert.deepEqual(sequence, [
      [0, 1, 1, 2, 2, 3, 3, 4, 5],
      [0, 1, 1, 2, 3, 4, 5],
      [0, 1, 1, 2, 3, 3, 4, 5],
    ][index]);
    assert.equal(chapter(inspectMoment(story).step), 6);
  }
});

test('Оптимальное решение даёт три звезды, один или два лишних хода оставляют две', () => {
  assert.deepEqual([4, 5, 6, 7, 12].map(moves => award(moves, 4)), [3, 2, 2, 1, 1]);
});

test('Для пяти катушек всегда хватает разных цветов, первая нить сохраняет цвет ответа', () => {
  for (const story of stories) {
    const rows = pattern(story);
    for (let i = 0; i <= rows.length; i++) {
      const palette = cordColors(rows.slice(0, i));
      assert.equal(new Set(palette.slice(0, 5)).size, 5);
      if (i) assert.equal(palette[0], rows[i - 1].color);
    }
  }
});

test('Расклад повторяется при возврате к ответам и меняется при новом ответе или новом прохождении', () => {
  const path = stories[0].slice(0, 4);
  const seed = puzzleSeed(2, path);
  assert.equal(puzzleSeed(2, [...path]), seed);
  assert.notEqual(puzzleSeed(3, path), seed);
  assert.notEqual(puzzleSeed(2, [...path.slice(0, -1), 'none']), seed);
});

test('Золотой шов замыкается и каждый стежок заканчивается на следующем огоньке', () => {
  assert.deepEqual(seam[0],seam.at(-1));
  assert.equal(stitchesTo(0),'');
  for(const [i,point] of seam.entries()) {
    const pieces=stitchesTo(i+1).split(' ');
    assert.equal(pieces.at(-1),point.join(','));
    if(i>0) {
      const [x,y]=seam[i-1];
      assert.ok(Math.hypot(point[0]-x,point[1]-y)>22);
    }
  }
});
