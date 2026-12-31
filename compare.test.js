/* Optional integration test. The editing tool itself has no dependencies.
   Set CHROMIUM_PATH to use a locally installed browser with Playwright. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}
const executablePath = process.env.CHROMIUM_PATH || chromium?.executablePath();
const available = chromium && executablePath && fs.existsSync(executablePath);

test('switch covers without losing edits and export the selected full-size frame', {
  skip: available ? false : 'Optional test requires Playwright and local Chromium'
}, async t => {
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true, isMobile: true, reducedMotion: 'reduce', offline: true
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(join(__dirname, 'index.html')).href, { timeout: 60000 });

  async function exportImage(button) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.tap(button)]);
    const png = await fs.promises.readFile(await download.path());
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1920);
    return png;
  }

  const original = await exportImage('#save');
  await page.tap('#pin');
  await page.fill('#title', 'Evening');
  await page.selectOption('#type', 'Mono');
  await page.selectOption('#position', 'Bottom');
  await page.tap('[data-ink="#111111"]');
  await page.locator('#seek').fill('2.34');
  await page.tap('#pin');
  await page.waitForSelector('#compare[open]');
  assert.equal(await page.textContent('#role-A'), 'Pinned');
  const current = await exportImage('#export-choice');
  assert(!current.equals(original));

  const thumb = page.locator('#cover-A');
  const twoColumns = await thumb.boundingBox();
  await page.tap('[name=grid][value="3"]');
  assert((await thumb.boundingBox()).width < twoColumns.width);
  await page.tap('[name=candidate][value=A]');
  assert((await exportImage('#export-choice')).equals(original));

  await page.tap('#edit-choice');
  assert.equal(await page.inputValue('#title'), 'Last\nlight.');
  assert.equal(await page.inputValue('#seek'), '0');
  await page.tap('#pin');
  assert.equal(await page.textContent('#role-B'), 'Pinned');
  await page.tap('[name=candidate][value=B]');
  await page.tap('#edit-choice');
  assert.equal(await page.inputValue('#title'), 'Evening');
  assert.equal(await page.inputValue('#type'), 'Mono');
  assert.equal(await page.inputValue('#position'), 'Bottom');
  assert.equal(await page.inputValue('#seek'), '2.34');
  assert.equal(await page.getAttribute('[data-ink="#111111"]', 'aria-pressed'), 'true');
  await page.tap('#pin');
  await page.tap('#discard');
  assert.equal(await page.innerText('#pin'), 'Pin cover A');
  assert((await exportImage('#save')).equals(current));
  assert.deepEqual(errors, []);
});
