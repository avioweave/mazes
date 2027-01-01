// Run against a local docs/ server or the deployed GitHub Pages site.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:8000/';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', r => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  const response = await page.goto(url, { waitUntil: 'networkidle' });
  assert.equal(response.status(), 200);
  assert.deepEqual(errors, []);
  assert.match(await page.locator('#stats').innerText(), /Traditional maze/);

  // Observe the renderer in this tab only. No test globals in the shipped demo.
  await page.evaluate(async () => {
    const { Scene } = await import('three');
    window.reflections = 0;
    Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
      if (renderer.getRenderTarget()) window.reflections++;
      else window.view = camera;
    };
  });
  const frame = () => page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  const position = () => page.evaluate(() => window.view.position.toArray());
  async function click(id) {
    await page.locator('#' + id).click();
    await frame();
  }
  async function steps(n) {
    await page.evaluate(count => {
      const canvas = document.querySelector('canvas');
      for (let i = 0; i < count; i++) canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -400 }));
    }, n);
    await frame();
  }
  await click('viewFirstPerson');
  const start = await position();
  assert.equal(start[1], 1.7);
  await page.keyboard.down('w');
  await frame();
  await page.keyboard.up('w');
  assert.notDeepEqual(await position(), start);
  await steps(12);
  const blocked = await position();
  await steps(5);
  assert.deepEqual(await position(), blocked);
  await click('viewOverhead');
  assert.ok((await position())[1] > 10);
  await click('viewFirstPerson');
  assert.deepEqual(await position(), blocked);
  await page.keyboard.press('r');
  await frame();
  assert.deepEqual(await position(), start);

  for (const type of ['traditional', 'mirror']) {
    await page.check(`input[name=mazeType][value=${type}]`);
    const select = page.locator(`#${type}Theme`);
    const themes = await select.locator('option').evaluateAll(options => options.map(o => o.value));
    assert.equal(themes.length, type === 'mirror' ? 6 : 3);
    for (const theme of themes) {
      const before = await page.evaluate(() => window.reflections);
      await select.selectOption(theme);
      await click('regen');
      assert.ok((await page.locator('#stats').innerText()).includes(theme));
      if (type === 'mirror') {
        assert.ok(await page.evaluate(() => window.reflections) > before, `No reflected render for ${theme}`);
      }
      if (theme === 'skyline-caverns') {
        const [startX, , startZ] = await position();
        await steps(1);
        assert.ok((await position())[1] < 1.65);
        await steps(4);
        const [x, , z] = await position();
        assert.ok(Math.hypot(x - startX, z - startZ) < 2, 'walked through first mirror');
      }
      console.log('Checked', theme);
    }
  }
  await click('darkMode');
  await click('regen');
  await click('viewOverhead');
  assert.deepEqual(errors, []);
  console.log('Verified both views and all themes without console or page errors at', url);
} finally {
  await browser.close();
}
