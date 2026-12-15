const test = require('node:test'),
  assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs'),
  path = require('node:path');
const { execFileSync } = require('node:child_process');
const { exercise } = require('../web/atlas-learning.js');
test(
  'Offline game explores Paris, issues group orders and restores play time and progress',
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
    const errors = [],
      cityScripts = [];
    page.on('request', (request) => {
      const city = request.url().match(/\/atlas-ui\/cities\/(\w+)\.js$/);
      if (city) cityScripts.push(city[1]);
    });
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
    const order = (act) => page.locator('#sheet[open] [data-order="' + act + '"]').click();
    const find = async (q) => {
      await page.locator('#search').fill(q);
      await page.locator('#search').press('Enter');
    };
    const state = () => page.evaluate(() => JSON.parse(localStorage.getItem('atlas-command.world.v1')));
    const time = () => page.evaluate(() => JSON.parse(localStorage.getItem('atlas-command.playtime.v1')));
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
    await find('Germany');
    assert.equal(await page.locator('#panel h1').textContent(), 'Germany');
    await click('right');
    await click('tilt');
    await click('north');
    await click('tilt');
    await click('tilt');
    await click('layer:Terrain');
    await click('layer:Political');
    await find('France');
    assert.deepEqual(cityScripts, []);
    await click('explore');
    assert.equal(await page.locator('#local-atlas[open] h2').textContent(), 'Paris');
    assert.deepEqual(cityScripts, ['FRA']);
    await click('poi:0');
    assert.equal(await page.locator('.city-feature strong').textContent(), 'Eiffel Tower');
    assert.equal(await page.locator('#local-atlas [data-act="flat"]').isVisible(), true);
    await snap('paris');
    await click('exit');
    await page.locator('#local-atlas').waitFor({ state: 'detached' });
    await find('Mexico');
    await click('lead');
    await click('speed:4');
    await click('build');
    await snap('build');
    await click('buy:city');
    await click('pause');
    await click('city');
    await page.waitForTimeout(650);
    await snap('city');
    await click('profile');
    await page.locator('[data-profile-close]').click();

    // Keep one unit at home and recall the other two for each attack.
    await click('units');
    await order('all');
    await order('unit:3');
    await order('save');
    await page.locator('#ord-name').fill('First group');
    await order('commit');
    const [squad] = (await state()).s.squads;
    assert.deepEqual(squad.ids, [1, 2]);
    await click('close');
    for (const place of ['Guatemala', 'Belize', 'Honduras']) {
      await find(place);
      await snap('select-' + place);
      assert.equal(await page.locator('#panel h1').textContent(), place);
      await click('direct');
      await order('group:' + squad.id);
      await order('choose');
      assert.match(await page.locator('#route [data-act="sendOrder"]').textContent(), /Attack/);
      await click('sendOrder');
      const { s, selected } = await state();
      assert.deepEqual(s.attacks[0].ids, squad.ids);
      assert.notEqual(s.owners[selected], 0);
      await page.waitForFunction(
        (id) => JSON.parse(localStorage.getItem('atlas-command.world.v1')).s.owners[id] === 0,
        selected,
        { timeout: 15000 },
      );
      await click('pause');
    }
    assert.equal(await page.locator('.atlas-learning').count(), 0);
    assert.equal(await page.evaluate(() => AtlasLearning.backup().history.length), 0);
    assert.equal((await state()).s.owners.filter((i) => i === 0).length, 4);
    await click('globe');
    assert.equal(await page.locator('#game.globe').count(), 1);
    await snap('globe');
    await click('globe');
    // Simulate the last moment of the first play interval in this isolated profile.
    await page.evaluate(() => {
      const key = 'atlas-command.playtime.v1';
      const clock = JSON.parse(localStorage.getItem(key));
      clock.used = AtlasPlaySettings.intervalMinutes * 60000 - 100;
      const newValue = JSON.stringify(clock);
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
    });
    await click('speed:4');
    await page.locator('.atlas-learning[open]').waitFor();
    const draft = await page.evaluate(() => AtlasLearning.backup().briefing);
    await snap('math');
    await page.reload();
    await click('pause');
    await page.locator('.atlas-learning[open]').waitFor();
    assert.equal(await page.evaluate(() => AtlasLearning.backup().briefing.seed), draft.seed);
    const problem = exercise(draft);
    for (const step of problem.steps) {
      const answer = String([step.answer].flat()[0]);
      if (step.choices) await page.getByRole('button', { name: answer, exact: true }).click();
      else await page.locator('.lc-input').fill(answer);
      await page.locator('.lc-submit').click();
    }
    await page.waitForSelector('.atlas-learning', { state: 'detached' });
    const w = await state();
    assert.equal(w.s.owners.filter((i) => i === 0).length, 4);
    assert.equal(w.s.operations, 3);
    assert.equal((await time()).cycle, 1);
    assert.ok(w.s.countries[w.s.home].built.includes('city') || w.s.countries[w.s.home].queue);
    await page.reload();
    await page.waitForSelector('#panel h1');
    assert.deepEqual((await state()).s.squads, [squad]);
    assert.equal(await page.evaluate(() => AtlasLearning.backup().history.length), 1);
    await click('units');
    await order('clear');
    await order('unit:3');
    await order('choose');
    await find('Guatemala');
    assert.match(await page.locator('#route [data-act="sendOrder"]').textContent(), /Defend/);
    await click('sendOrder');
    await click('pause');
    const defending = await state();
    assert.equal(defending.s.units.find((u) => u.id === 3).move.to, defending.selected);
    await click('world');
    await page.waitForTimeout(480);
    await snap('world');
    await click('units');
    await click('close');
    await click('settings');
    const [download] = await Promise.all([page.waitForEvent('download'), click('backup')]);
    const file = path.join(dir, 'backup.json');
    await download.saveAs(file);
    const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(backup.playtime, await time());
    assert.equal(backup.learning.history.length, 1);
    await click('new');
    await click('reset');
    assert.equal((await state()).s, null);
    await click('settings');
    await page.locator('#import').setInputFiles(file);
    await click('confirmImport');
    const restored = await state();
    assert.equal(restored.s.operations, 4);
    assert.deepEqual(restored.s.squads, [squad]);
    assert.deepEqual(restored.s.units, defending.s.units);
    assert.deepEqual(await time(), backup.playtime);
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
