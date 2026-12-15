const test = require('node:test'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs'),
  path = require('node:path');
const { execFileSync } = require('node:child_process');
const { exercise } = require('../web/atlas-learning.js');
test(
  'Safari engine opens the packaged offline game and completes a three-country operation',
  { skip: !process.env.ATLAS_WEBKIT },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'atlas-play-'));
    t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
    execFileSync('unzip', ['-q', path.resolve(__dirname, '../Atlas-Command-Browser.zip'), '-d', dir]);
    const pw = require('playwright');
    const browser = process.env.ATLAS_CHROME
      ? await pw.chromium.launch({ channel: 'chrome' })
      : await pw.webkit.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.log(e.message, e.stack?.slice(0, 420));
    });
    page.on('console', (m) => {
      if (/INVALID_|GL_INVALID|shader error/i.test(m.text())) errors.push(m.text());
      if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 1000));
    });
    await page.route(/^https?:/, (r) => {
      errors.push(r.request().url());
      return r.abort();
    });
    page.setDefaultTimeout(6000);
    const open = async () => {
      await page.goto(pathToFileURL(path.join(dir, 'Atlas Command/index.html')).href);
      await page.waitForURL(/Game\/index.html$/);
      await page.waitForSelector('#loader[hidden]', { state: 'attached' });
    };
    const click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click();
    const find = async (q) => {
      await page.locator('#search').fill(q);
      await page.locator('#search').press('Enter');
    };
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('atlas-command.world.v1')));
    const snap = async (key) => {
      await page.waitForTimeout(250);
      if (process.env.ATLAS_PREVIEW)
        await page.screenshot({ path: path.join(process.env.ATLAS_PREVIEW, key + '.png') });
    };
    await open();
    await page.waitForTimeout(1000);
    console.log('3D map active:', await page.locator('#surface').isVisible());
    await snap('first');
    assert.equal(await page.locator('#surface').isVisible(), true);
    const performance = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const start = window.performance.now();
          let frames = 0;
          function draw(now) {
            if (now - start > 1500) resolve(Math.round((frames * 1000) / (now - start)));
            else {
              frames++;
              requestAnimationFrame(draw);
            }
          }
          requestAnimationFrame(draw);
        }),
    );
    console.log('Initial map, browser frame callbacks per second:', performance);
    await page.mouse.click(1033, 287);
    assert.equal(await page.locator('#panel h1').textContent(), 'Germany');
    await click('right');
    await click('tilt');
    await click('north');
    await click('tilt');
    await click('tilt');
    await click('layer:Terrain');
    await click('layer:Political');
    await find('Mexico');
    await click('lead');
    await click('speed:4');
    await click('build');
    await snap('build');
    await click('buy:city');
    await click('city');
    await page.waitForTimeout(650);
    await snap('city');
    await click('profile');
    await page.locator('[data-profile-close]').click();
    for (const place of ['Guatemala', 'Belize', 'Honduras']) {
      await find(place);
      await snap('select-' + place);
      assert.equal(await page.locator('#panel h1').textContent(), place);
      await click('add');
    }
    await snap('route');
    await click('brief');
    const draft = await page.evaluate(() => AtlasLearning.backup().briefing);
    await snap('math');
    await page.reload();
    await click('brief');
    const problem = exercise(draft);
    for (const step of problem.steps) {
      await page.locator('.lc-input').fill(String([step.answer].flat()[0]));
      await page.locator('.lc-submit').click();
    }
    await page.waitForSelector('.atlas-learning', { state: 'detached' });
    const w = await state();
    assert.equal(w.s.owners.filter((i) => i === 0).length, 4);
    assert.equal(w.s.operations, 1);
    assert.ok(w.s.countries[w.s.home].built.includes('city') || w.s.countries[w.s.home].queue);
    await page.reload();
    await page.waitForSelector('#panel h1');
    assert.equal((await state()).s.operations, 1);
    assert.equal(await page.evaluate(() => AtlasLearning.backup().history.length), 1);
    await click('units');
    await click('move:2');
    await click('pick:70');
    assert.equal((await state()).s.units.find((u) => u.id === 2).move.to, 70);
    await click('speed:4');
    await click('world');
    await page.waitForTimeout(480);
    await snap('world');
    await click('units');
    await click('close');
    await click('settings');
    const [download] = await Promise.all([page.waitForEvent('download'), click('backup')]);
    const file = path.join(dir, 'backup.json');
    await download.saveAs(file);
    await click('new');
    await click('reset');
    await click('settings');
    await page.locator('#import').setInputFiles(file);
    await click('confirmImport');
    assert.equal((await state()).s.operations, 1);
    await find('Vatican');
    await snap('tiny');
    await click('pact');
    await click('agree:trade');
    await click('home');
    await click('edit');
    await page.locator('#cn').fill('My country');
    await click('apply');
    assert.equal(await page.locator('#panel h1').textContent(), 'My country');
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : orig.call(this, type, ...args);
      };
    });
    await page.reload();
    await page.waitForSelector('#flat');
    await snap('flat');
    await find('Japan');
    assert.equal(await page.locator('#panel h1').textContent(), 'Japan');
    assert.deepEqual(errors, []);
  },
);
