const test = require('node:test');
const assert = require('node:assert/strict');
const { fit, wrap, sampleTimes } = require('./frame.js');

test('crop fills the target and centers a landscape source', () => {
  assert.deepEqual(fit(400, 200, 100, 200), [-150, 0, 400, 200]);
});

test('contain preserves the whole picture and centers letterboxing', () => {
  assert.deepEqual(fit(400, 200, 100, 200, true), [0, 75, 100, 50]);
  assert.deepEqual(fit(1080, 1920, 540, 960, true), [0, 0, 540, 960]);
});

test('strip frames sample the center of each time interval', () => {
  assert.deepEqual(sampleTimes(3, 3), [0.5, 1.5, 2.5]);
  assert.deepEqual(sampleTimes(0.5, 2), [0.125, 0.375]);
});

test('wrap honors line breaks, word boundaries and long strings', () => {
  const measure = value => Array.from(value).length;
  assert.deepEqual(wrap('New day\nA long phrase', 7, measure), ['New day', 'A long', 'phrase']);
  assert.deepEqual(wrap('Music🎧video', 6, measure), ['Music🎧', 'video']);
});

test('change detection compares luma per pixel, ignoring alpha', () => {
  const { difference } = require('./frame.js');
  const a = [0, 0, 0, 255, 255, 255, 255, 0];
  const b = [255, 255, 255, 255, 255, 255, 255, 255];
  assert.equal(difference(a, a), 0);
  assert(Math.abs(difference(a, b) - 127.5) < 1e-8);
  assert.throws(() => difference(a, []), RangeError);
});

test('guide checks include exact boundaries and report multiple edges', () => {
  const { overflow } = require('./frame.js');
  const box = { top: 10, left: 10, right: 90, bottom: 90 };
  assert.deepEqual(overflow(box, [10, 10, 10, 10], 100, 100), []);
  assert.deepEqual(overflow(box, [12, 22, 7, 7], 100, 100), ['top', 'right']);
});

test('ink choice ignores bright areas outside the drawn letters', () => {
  const { chooseInk } = require('./frame.js');
  const pixels = [0, 0, 0, 255, 255, 255, 255, 255];
  assert.equal(chooseInk(pixels, [0, 0, 0, 255, 0, 0, 0, 0]), '#fff7df');
  assert.equal(chooseInk(pixels, [0, 0, 0, 0, 0, 0, 0, 255]), '#111111');
  assert.equal(chooseInk(pixels, new Uint8Array(8)), null);
});

test('phone titles shrink before splitting short words across lines', () => {
  const { titleLayout } = require('./frame.js');
  const measure = (value, size) => value.length * size * 0.72;
  const golden = titleLayout('GOLDEN\nHOUR', measure);
  assert.deepEqual(golden.lines, ['GOLDEN', 'HOUR']);
  assert(measure('GOLDEN', golden.size) <= 760);
  const long = titleLayout('A'.repeat(70), measure);
  assert(long.lines.length * long.size <= 640);
  assert(long.lines.every(line => measure(line, long.size) <= 760));
});
