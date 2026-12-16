// Run against the offline release, in a fresh profile. Set ATLAS_CHROME=1
// with ATLAS_WEBKIT=1 to exercise the identical journey in desktop Chrome.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const options = { skip: !process.env.ATLAS_WEBKIT };
const world = 'atlas-command.world.v1';
const timer = 'atlas-command.playtime.v1';
async function game(t, math = true) {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'atlas-command-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  execFileSync('unzip', ['-q', path.resolve(__dirname, '../Atlas-Command-Browser.zip'), '-d', dir]);
  const folder = path.join(dir, 'Atlas Command');
  assert.ok(!fs.readdirSync(dir, { recursive: true }).some((n) => n.endsWith('Atlas-Parent.json')));
  if (!math) {
    // Simulate a second parent build without changing the real preference
    // or the generated application used by other tests.
    await require('esbuild').build({
      entryPoints: [path.resolve(__dirname, '../atlas/app.js')],
      bundle: true,
      minify: true,
      target: ['safari16', 'chrome110'],
      define: { __ATLAS_MATH_ENABLED__: 'false' },
      outfile: path.join(folder, 'Game/atlas-ui/game.js'),
    });
  }
  const { chromium, webkit } = require('playwright');
  const browser = process.env.ATLAS_CHROME
    ? await chromium.launch({ channel: 'chrome' })
    : await webkit.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1024, height: 540 } });
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (/Illustrated scene used|GL_INVALID|shader error/i.test(m.text())) errors.push(m.text());
  });
  await page.route(/^https?:/, (r) => {
    errors.push(r.request().url());
    return r.abort();
  });
  await page.addInitScript(
    ({ world, timer, math }) => {
      if (!location.href.endsWith('/Game/index.html')) return;
      const setup = sessionStorage.getItem('setup');
      if (setup) {
        localStorage.setItem(world, setup);
        sessionStorage.removeItem('setup');
      }
      if (!math && !localStorage.getItem(timer))
        localStorage.setItem(
          timer,
          JSON.stringify({ version: 1, cycle: 1, id: '114', used: 900000, solved: 0 }),
        );
    },
    { world, timer, math },
  );
  const state = (k = world) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), k);
  const loaded = () => page.waitForSelector('#loader[hidden]', { state: 'attached' });
  await page.goto(pathToFileURL(path.join(folder, 'index.html')).href);
  await page.waitForURL(/Game\/index.html$/);
  await loaded();
  const click = (k, attr = 'act') =>
    page
      .locator('[data-' + attr + '="' + k + '"]:visible')
      .first()
      .click();
  const search = async (value) => {
    await page.fill('#search', value);
    await page.press('#search', 'Enter');
  };
  const setup = async (fn) => {
    const edited = await page.evaluate(fn, await state());
    await page.evaluate((w) => {
      if (!AtlasStrategy.valid(w.s)) throw Error('Invalid test state');
      sessionStorage.setItem('setup', JSON.stringify(w));
    }, edited);
    await page.reload();
    await loaded();
  };
  const fits = async (...selectors) => {
    for (const selector of ['#bar', ...selectors]) {
      const size = await page.locator(selector).evaluate((e) => {
        const r = e.getBoundingClientRect();
        return [
          e.scrollWidth - e.clientWidth,
          e.scrollHeight - e.clientHeight,
          r.right - innerWidth,
          r.bottom - innerHeight,
          -r.x,
          -r.y,
        ];
      });
      assert.ok(
        size.every((n) => n <= 2),
        selector + ' overflows ' + size,
      );
    }
  };
  return { page, click, state, search, setup, errors, fits };
}
test(
  'small laptop can build, train, send half a large army, preview a battle and return to its order',
  options,
  async (t) => {
    const { page, click, search, state, setup, errors, fits } = await game(t);
    await fits('#panel');
    await click('drill');
    await page.waitForSelector('#cinema canvas');
    await click('continue', 'film');
    assert.ok(!(await state())?.s);
    await search('Mexico');
    await click('lead');
    await click('pause');
    await fits('#panel', '.home-tools');
    await click('build');
    await fits('#sheet', '.base', '.base-body', '.base-detail');
    await click('train', 'base');
    await click('plus:infantry', 'train');
    await click('airport', 'unlock');
    await click('train', 'base');
    assert.equal(await page.inputValue('#train-infantry'), '1');
    await fits('#sheet', '.base', '.training');
    await page.click('#train-confirm');
    await click('pause');
    assert.equal((await state()).s.units.filter((u) => !u.owner).length, 4);
    await setup((w) => {
      const s = w.s;
      s.points = 100000;
      const id = (c) => DungeonCampaign.NATIONS.find((n) => n.code === c).id;
      const us = id('USA');
      s.owners[us] = 0;
      for (const site of [s.home, us]) {
        s.countries[site].built = Object.keys(AtlasStrategy.BUILDINGS);
        AtlasStrategy.trainBatch(s, site, { infantry: 350, tank: 75, jet: 50, ship: 25 });
      }
      w.selected = id('GTM');
      return w;
    });
    await click('direct');
    const slider = page.locator('#ord-slider');
    assert.equal(Number(await slider.inputValue()), 1);
    await page.selectOption('#ord-source', { index: 1 });
    assert.equal(Number(await slider.inputValue()), 1, 'changing origin should not send everyone');
    await page.locator('[data-kind=infantry] input').fill('17');
    await page.locator('[data-kind=tank] input').fill('5');
    await page.selectOption('#ord-source', { index: 2 });
    assert.equal(await page.inputValue('[data-kind=infantry] input'), '17');
    assert.equal(await page.inputValue('[data-kind=tank] input'), '5');
    await page.selectOption('#ord-source', { index: 0 });
    await click('percent:50', 'order');
    await fits('#sheet', '.orders', '.ord-roster', '.ord-totals', '.ord-destination', '.ord-review');
    assert.equal(Number(await slider.inputValue()), 477);
    await page.waitForSelector('.ord-brief canvas');
    const preview = await page.locator('.ord-brief canvas').elementHandle();
    await click('percent:75', 'order');
    assert.equal(await preview.evaluate((e) => e === document.querySelector('.ord-brief canvas')), true);
    await click('percent:50', 'order');
    assert.match(await page.textContent('.stage-badge'), /477/);
    assert.equal(await page.locator('.ord-kind').count(), 4);
    assert.equal(await page.locator('[data-kind=ship] input').isDisabled(), true);
    const original = await state();
    await page.click('.drill-btn');
    await page.waitForSelector('#cinema canvas');
    await fits('#cinema');
    await click('camera', 'film');
    await click('slow', 'film');
    await page.selectOption('#cinema select', { label: 'Sword duel' });
    await page.waitForSelector('#cinema[open] canvas');
    await page.selectOption('#cinema select', { label: 'Air chase' });
    await page.waitForSelector('#cinema[open] canvas');
    await click('continue', 'film');
    await page.waitForSelector('#sheet .stage-view canvas');
    assert.deepEqual((await state()).s, original.s);
    assert.equal(Number(await slider.inputValue()), 477);
    await page.selectOption('#ord-source', { index: 1 });
    const count = Number(await slider.inputValue());
    assert.equal(count, Math.round(Number(await slider.getAttribute('max')) / 2));
    const site = Number(await page.inputValue('#ord-source'));
    await click('choose', 'order');
    await fits('#route', '.map-portion');
    await click('share:25');
    await page.click('#panel [data-act="units"]');
    assert.equal(Number(await page.inputValue('#ord-source')), site);
    assert.equal(await page.getAttribute('[data-order="percent:25"]', 'aria-pressed'), 'true');
    await click('choose', 'order');
    await click('share:50');
    assert.match(
      await page.locator('#route [data-act=sendOrder]').textContent(),
      new RegExp('with ' + count + ' groups'),
    );
    await click('sendOrder');
    await click('pause');
    const sent = (await state()).s.attacks[0];
    assert.equal(sent.ids.length, count);
    assert.ok(sent.ids.every((id) => original.s.units.find((u) => u.id === id).country === site));
    assert.deepEqual(errors, []);
  },
);
test(
  'real defense and a saved replay agree, while a Sky Mail retry changes no math history',
  options,
  async (t) => {
    const { page, click, search, state, setup, errors, fits } = await game(t);
    await search('Mexico');
    await click('lead');
    await click('pause');
    await setup((w) => {
      const s = w.s,
        id = (c) => DungeonCampaign.NATIONS.find((n) => n.code === c).id;
      const usa = id('USA'),
        can = id('CAN');
      s.owners[usa] = 0;
      const owner = s.owners[can] > 0 ? s.owners[can] : 1;
      s.owners[can] = owner;
      s.units.find((u) => u.owner === owner).country = can;
      s.units.find((u) => u.id === 1).country = usa;
      s.warnings = [{ owner, target: usa, due: s.day + 1 }];
      w.selected = usa;
      return w;
    });
    await click('speed:4');
    await page.waitForSelector('#cinema canvas');
    await click('continue', 'film');
    await click('pause');
    const saved = await state();
    assert.equal(saved.historyLog[0].kind, 'defense');
    assert.equal(saved.historyLog[0].won, true);
    await page.reload();
    await page.waitForSelector('#loader[hidden]', { state: 'attached' });
    await click('news');
    await click('replay:0');
    await page.waitForSelector('#cinema canvas');
    await click('continue', 'film');
    await click('close');
    assert.deepEqual((await state()).s, saved.s);
    await click('skyship');
    await fits('#sheet', '.sky', '.sky-left', '.sky-right');
    await click('mail', 'sky');
    const { skyQuestion } = await import('../atlas/skyship.mjs');
    for (let i = 0; i < 3; i++) {
      const w = await state();
      const q = skyQuestion(w.ship, w.s.home, w.s.owners.length);
      if (i === 0) {
        await click('answer' + q.values.findIndex((n) => n !== q.answer), 'sky');
        assert.equal((await state()).ship.mail, 0);
      }
      await click('answer' + q.values.indexOf(q.answer), 'sky');
      await click('next', 'sky');
    }
    assert.equal((await state()).ship.fuel, 2);
    assert.equal(await page.evaluate(() => AtlasLearning.backup().history.length), 0);
    assert.deepEqual(errors, []);
  },
);
test('the parent build can omit math, even with an overdue break from an older game', options, async (t) => {
  const { page, click, state, errors } = await game(t, false);
  const clock = await state(timer);
  await click('lead');
  await click('speed:4');
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).s.day > 1, world);
  await click('pause');
  assert.equal(
    await page.locator('#remaining,[data-act=practice],[data-act=academy],.atlas-learning').count(),
    0,
  );
  await click('skyship');
  assert.equal(await page.locator('[data-sky=mail]').count(), 0);
  await click('close');
  await click('guide');
  assert.doesNotMatch(await page.locator('#sheet').textContent(), /math break|academy|sky mail/i);
  await click('close');
  assert.deepEqual(await state(timer), clock);
  assert.deepEqual(errors, []);
});

test(
  'the portable release offers compact help, diplomacy, trips, and an exportable 3D photo',
  options,
  async (t) => {
    const { page, click, search, state, errors, fits } = await game(t);
    await search('Mexico');
    await click('lead');
    await click('pause');
    for (const menu of ['settings', 'goals', 'standings', 'policy', 'income', 'guide']) {
      await click(menu);
      await fits('#sheet');
      if (menu === 'guide') {
        for (const topic of ['map', 'build', 'orders', 'battle', 'people', 'sky', 'math']) {
          await click('guide:' + topic);
          await fits('#sheet', '.guidebook article', '.guidebook nav');
        }
      }
      await click('close');
    }
    await click('front');
    await page.fill('.country-query input', 'Belmopan');
    await page.press('.country-query input', 'Enter');
    assert.equal(await page.textContent('#panel h1'), 'Belize');
    await fits('#panel');
    await click('goals');
    await click('partners');
    await fits('#sheet', '.directory');
    await page.fill('.country-query input', 'London');
    await page.press('.country-query input', 'Enter');
    await click('agree:trade');
    await click('pause');
    await click('pact');
    await click('treaties');
    assert.equal(await page.locator('.country-card').count(), 1);
    assert.match(await page.textContent('.country-cards'), /United Kingdom.+Trade/);
    await click('close');
    await search('Guatemala');
    await click('direct');
    await click('all', 'order');
    await click('choose', 'order');
    await click('sendOrder');
    await click('pause');
    const before = await state();
    const dest = before.s.attacks[0].to;
    await click('world');
    await click('news');
    await page.locator('.trip-log .trip-link').click();
    assert.equal((await state()).selected, dest);
    assert.deepEqual(await page.locator('.trip-types > span').allTextContents(), ['× 2', '× 1']);
    await click('news');
    await click('drill:3');
    await page.waitForSelector('#cinema canvas');
    assert.equal(await page.inputValue('#cinema select'), '3');
    await click('photo', 'film');
    await fits('#cinema');
    await page.locator('.film-screen').press('ArrowRight');
    await page.locator('.film-screen').press('=');
    const pending = page.waitForEvent('download');
    await click('snapshot', 'film');
    const file = await pending;
    const png = fs.readFileSync(await file.path());
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.ok(png.readUInt32BE(16) >= 800 && png.readUInt32BE(20) >= 300);
    assert.ok(png.byteLength > 30000);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#cinema.photo').count(), 0);
    await click('continue', 'film');
    await click('close');
    assert.deepEqual((await state()).s, before.s);
    await click('speed:4');
    await page.waitForSelector('#cinema canvas');
    await click('continue', 'film');
    await click('pause');
    const after = await state();
    assert.equal(after.s.owners[dest], 0);
    assert.equal(after.historyLog[0].country, dest);
    assert.equal(after.historyLog[0].won, true);
    await click('globe');
    await click('plus');
    await click('layer:Terrain');
    await click('globe');
    assert.deepEqual(errors, []);
  },
);

test('Great Projects and route cards fit a small laptop and activate both 3D rewards', options, async (t) => {
  const { page, click, search, state, setup, errors, fits } = await game(t);
  await search('Mexico');
  await click('lead');
  await click('pause');
  await click('goals');
  await click('great');
  await fits('#sheet', '.great-desk');
  assert.equal(await page.locator('[data-act^="ambition:"]').count(), 0);
  await click('close');
  await setup((w) => {
    const s = w.s;
    for (const code of ['USA', 'GTM', 'HND', 'BLZ', 'SLV'])
      s.owners[DungeonCampaign.NATIONS.find((n) => n.code === code).id] = 0;
    s.points = 480;
    s.reserves = 1;
    return w;
  });
  await click('goals');
  await fits('#sheet', '.goal-desk');
  await click('great');
  await click('ambition:rail');
  assert.equal((await state()).s.ambition, 'rail');
  await page.locator('.wonder.active .full').click();
  for (const key of ['rail', 'airport', 'harbor']) {
    await click(key, 'project');
    await page.locator('.route-compare').click();
    await fits('#sheet', '.base-chart', '.base-detail');
    const area = await page.locator('.base-chart canvas').evaluate((c) => c.width * c.height);
    assert.ok(area > 320 * 130);
    await page.locator('.route-options select').selectOption({ index: 1 });
    assert.match(await page.locator('.route-outcome').innerText(), /day/);
    await page.locator('.route-options button').click();
    await fits('#sheet', '.base-detail');
  }
  assert.equal((await state()).s.points, 480);
  await click('rail', 'project');
  await click('buy:rail');
  await click('pause');
  assert.equal((await state()).s.points, 460);
  await setup((w) => {
    const s = w.s;
    const plans = AtlasStrategy.greatProjects(s);
    for (const p of plans) {
      for (const site of p.plan) if (!site.days) s.countries[site.id].built.push(p.key);
    }
    AtlasStrategy.tick(s, 6);
    return w;
  });
  await click('goals');
  await click('great');
  await click('ambition:university');
  await fits('#sheet', '.great-desk');
  const medals = (await state()).s.medals;
  assert.ok(medals.includes('Atlas Express') && medals.includes('University towns'));
  await click('landmark:university');
  await page.waitForTimeout(320);
  await click('goals');
  await click('great');
  await click('landmark:rail');
  await page.waitForTimeout(410);
  await click('minus');
  await fits('#panel');
  assert.deepEqual(errors, []);
});

test('the printable time-lapse rewinds borders while the live game stays put', options, async (t) => {
  const { page, click, state, setup, errors, fits } = await game(t);
  await click('lead');
  await click('pause');
  assert.equal((await state()).mapLog.length, 1);
  await click('news');
  await click('recap:news');
  assert.ok(await page.locator('[data-day=play]').isDisabled());
  await page.click('.recap [data-act=news]');
  await click('close');
  await setup((w) => {
    for (let i = 0; i < 64; i++) {
      AtlasStrategy.tick(w.s);
      const map = w.s.owners.map((o) => o + 1).join('');
      if (map !== w.mapLog.at(-1).map) w.mapLog.push({ day: w.s.day, map });
    }
    return w;
  });
  await click('standings');
  await click('recap:standings');
  await fits('#sheet', '.recap', '.recap-toolbar');
  const original = await state();
  assert.match(await page.textContent('.recap output'), /Day 65/);
  await click('prev', 'day');
  assert.doesNotMatch(await page.textContent('.recap output'), /Day 65/);
  await click('next', 'day');
  await click('play', 'day');
  await page.waitForFunction(() => Number(document.querySelector('.recap input').value) > 0);
  await click('play', 'day');
  const pending = page.waitForEvent('download');
  await click('save', 'day');
  const image = await pending;
  assert.match(image.suggestedFilename(), /^Atlas-Command-Map-Day-\d+\.png$/);
  const bytes = fs.readFileSync(await image.path());
  assert.equal(bytes.readUInt32BE(16), 2600);
  assert.equal(bytes.readUInt32BE(20), 1080);
  await page.click('.recap [data-act=standings]');
  await click('close');
  assert.deepEqual((await state()).s, original.s);
  assert.deepEqual((await state()).mapLog, original.mapLog);
  assert.deepEqual(errors, []);
});

test(
  'destination pages, urgent countries and next-trip arrows keep a paused order editable',
  options,
  async (t) => {
    const { page, click, state, search, setup, errors, fits } = await game(t);
    await search('Mexico');
    await click('lead');
    await click('pause');
    await click('units');
    await fits('#sheet', '.ord-choices', '.ord-grid');
    await click('percent:50', 'order');
    await page.locator('.ord-grid button').first().click();
    const original = await page.textContent('.ord-target b');
    await click('swap:1', 'order');
    assert.notEqual(await page.textContent('.ord-target b'), original);
    await click('swap:-1', 'order');
    assert.equal(await page.textContent('.ord-target b'), original);
    assert.equal(await page.getAttribute('[data-order="percent:50"]', 'aria-pressed'), 'true');
    await click('untarget', 'order');
    await click('list:1', 'order');
    assert.equal(await page.locator('.ord-grid .ord-land').count(), 1);
    await click('close');
    await setup((w) => {
      const s = w.s;
      for (let i = 0; i < 22; i++) if (s.owners[i] === -1) s.owners[i] = 0;
      const id = (c) => DungeonCampaign.NATIONS.find((n) => n.code === c).id;
      s.owners[id('USA')] = 0;
      if (s.owners[id('CAN')] < 1) s.owners[id('CAN')] = 1;
      s.warnings = [{ owner: s.owners[id('CAN')], target: id('USA'), due: s.day + 3 }];
      return w;
    });
    await click('units');
    const snapshot = await state();
    assert.equal(await page.getAttribute('[data-order="list:2"]', 'aria-pressed'), 'true');
    assert.match(await page.textContent('.ord-grid'), /Defend by day 4/);
    await click('list:1', 'order');
    await fits('#sheet', '.ord-choices', '.ord-grid');
    assert.equal(await page.locator('.ord-grid .ord-land').count(), 6);
    const first = await page.textContent('.ord-grid');
    await click('page:1', 'order');
    assert.notEqual(await page.textContent('.ord-grid'), first);
    await click('page:-1', 'order');
    assert.equal(await page.textContent('.ord-grid'), first);
    await click('list:0', 'order');
    await page.fill('#ord-destination', 'Guatemala');
    await page.press('#ord-destination', 'Enter');
    assert.equal(await page.textContent('.ord-target b'), 'Guatemala');
    await click('close');
    assert.deepEqual((await state()).s, snapshot.s);
    assert.deepEqual(errors, []);
  },
);

test(
  'Edit opens the country builder, forks a live save and switches between named maps',
  options,
  async (t) => {
    const { page, click, search, state, fits, errors } = await game(t);
    const ws = (k) => click(k, 'ws');
    const switchTo = async (k) => {
      await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), ws(k)]);
      await page.waitForSelector('#loader[hidden]', { state: 'attached' });
    };
    const activeKey = () => page.evaluate(() => AtlasBorders.worldKey);
    const select = async (region) => {
      await page.fill('.ws-picker input', region);
      await ws('select');
    };
    await search('United States');
    await click('lead');
    await click('pause');
    await click('edit');
    await fits('#sheet', '.edit-map-actions');
    await click('borders');
    await fits('#atlas-workshop', '.ws-tools');
    await select('Tennessee');
    await page.fill('.ws-name', 'Auroria');
    await page.fill('.ws-capital', 'Comet City');
    await ws('pattern');
    await ws('stage');
    await ws('change');
    await select('Kentucky');
    await ws('stage');
    await ws('apply');
    await switchTo('copy');
    const firstKey = await activeKey();
    const first = await state(firstKey);
    assert.equal(first.s.countries.length, 196);
    assert.equal(first.s.owners[195], -1);
    assert.equal(first.selected, 195);
    assert.equal(await page.textContent('#panel h1'), 'Auroria');
    assert.equal(await page.evaluate(() => AtlasBorders.design[0].pattern), 1);
    assert.equal(await page.evaluate(() => AtlasBorders.design[0].regions.length), 2);
    assert.equal(await page.evaluate(() => DungeonCapitals.get(195).name), 'Comet City');
    await page.keyboard.press('c');
    await ws('stop');
    await ws('transfer');
    await page.selectOption('.ws-into select', 'MEX');
    await select('Texas');
    await fits('#atlas-workshop', '.ws-tools');
    await ws('stage');
    await ws('apply');
    await switchTo('copy');
    assert.equal(await page.evaluate(() => AtlasRegions.cities.find((p) => p.name === 'Dallas').code), 'MEX');
    await page.keyboard.press('c');
    await ws('original');
    await switchTo('confirm');
    assert.equal(await activeKey(), world);
    assert.equal((await state()).s.countries.length, 195);
    await page.keyboard.press('c');
    await page.selectOption('.ws-saved', firstKey);
    await switchTo('confirm');
    assert.equal(await activeKey(), firstKey);
    assert.deepEqual((await state(firstKey)).s, first.s);
    assert.deepEqual(errors, []);
  },
);

test(
  'draw and drag a new border, lead the country and restore its flag and crowns from backup',
  options,
  async (t) => {
    const { page, click, search, state, errors } = await game(t);
    const ws = (k) => click(k, 'ws');
    await search('United States');
    await click('borders');
    await ws('draw');
    const box = await page.locator('#atlas-workshop canvas').boundingBox();
    const xy = (x, y) => [box.x + x * box.width, box.y + y * box.height];
    for (const p of [
      [0.38, 0.26],
      [0.52, 0.4],
      [0.58, 0.49],
      [0.48, 0.68],
      [0.37, 0.62],
    ])
      await page.mouse.click(...xy(...p));
    await page.mouse.move(...xy(0.52, 0.4));
    await page.mouse.down();
    await page.mouse.move(...xy(0.55, 0.34), { steps: 6 });
    await page.mouse.up();
    await page.fill('.ws-name', 'Starlight');
    await page.fill('.ws-capital', 'Twinkle');
    await ws('pattern');
    await ws('stage');
    await ws('remove');
    await ws('revert');
    await ws('apply');
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), ws('confirm')]);
    await page.waitForSelector('#loader[hidden]', { state: 'attached' });
    assert.equal(await page.textContent('#panel h1'), 'Starlight');
    await click('lead');
    await click('pause');
    const key = await page.evaluate(() => AtlasBorders.worldKey);
    assert.equal((await state(key)).s.home, 195);
    const tour = 'atlas-command.pachinko.v1';
    await page.evaluate(
      (tour) => localStorage.setItem(tour, JSON.stringify({ visited: [1], crowns: [1] })),
      tour,
    );
    await click('settings');
    const [download] = await Promise.all([page.waitForEvent('download'), click('backup')]);
    const file = await download.path();
    const src = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(src.map[0].points.length, 5);
    assert.equal(src.map[0].pattern, 1);
    assert.deepEqual(src.crowns, [1]);
    await page.evaluate(
      (tour) => localStorage.setItem(tour, JSON.stringify({ visited: [3], crowns: [3] })),
      tour,
    );
    await page.setInputFiles('#import', file);
    await click('confirmImport');
    assert.deepEqual(await state(tour), { visited: [3], crowns: [3, 1] });
    assert.equal((await state(key)).s.home, 195);
    assert.deepEqual(errors, []);
  },
);

test(
  'Royal Pachinko rotates all eight boards offline, locks the choice on launch and remembers after reload',
  options,
  async (t) => {
    const { page, click, search, setup, errors, fits, state } = await game(t);
    await search('Mexico');
    await click('lead');
    await click('pause');
    await setup((w) => {
      w.s.countries[w.s.home].venue = 2;
      return w;
    });
    const home = (await state()).s.home;
    const start = async () => {
      await click('festival:' + home);
      await click('playFestival:' + home + ',local,pachinko');
      await page.waitForSelector('.pk-tour select');
    };
    const select = page.locator('.pk-tour select');
    const visited = new Set();
    for (let i = 0; i < 8; i++) {
      await start();
      await fits('#sheet', '.pk-tour');
      visited.add(await select.inputValue());
      if (i === 0) {
        await page.click('.pk-launch');
        assert.ok(await select.isDisabled());
        await page.reload();
        await page.waitForSelector('#loader[hidden]', { state: 'attached' });
      } else await click('close');
    }
    assert.equal(visited.size, 8);
    const last = Array.from(visited).at(-1);
    await start();
    assert.notEqual(await select.inputValue(), last);
    for (const [i, title] of [
      [1, 'Coral Cove'],
      [3, 'Ring Station'],
      [5, 'Royal Keep'],
    ]) {
      await select.selectOption({ label: title });
      assert.equal(await select.inputValue(), String(i));
      if (process.env.ATLAS_PREVIEW)
        await page.screenshot({ path: path.join(process.env.ATLAS_PREVIEW, 'board-' + i + '.png') });
    }
    await click('close');
    assert.deepEqual(errors, []);
  },
);
