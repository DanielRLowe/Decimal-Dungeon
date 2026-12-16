// Capture real offline screens in disposable browser profiles. No live
// campaign, network connection or user browser is involved.
import { chromium, webkit } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
const [mode = 'base', size = '1152x610', engine = 'webkit'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const folder = join(tmpdir(), 'atlas-previews', mode + '-' + size + '-' + engine);
mkdirSync(folder, { recursive: true });
console.log(folder);
const browser = engine === 'chrome' ? await chromium.launch({ channel: 'chrome' }) : await webkit.launch();
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
page.setDefaultTimeout(9000);
page.setDefaultNavigationTimeout(25000);
page.on('pageerror', (e) => {
  console.error('Error', e.message, e.stack?.slice(0, 380));
  process.exitCode = 1;
});
page.on('console', (e) => {
  if (['error', 'warning'].includes(e.type())) console.warn(e.text().slice(0, 600));
});
await page.route(/^https?:/, (r) => r.abort());
const snap = async (key, wait = 220) => {
  if (wait) await page.waitForTimeout(wait);
  await page.screenshot({ path: join(folder, key + '.png') });
  const issues = await page.evaluate(() => {
    const bad = [];
    for (const id of [
      '#game',
      '#bar',
      '#sheet[open]',
      '.base',
      '.base-body',
      '.base-detail',
      '.training',
      '.base-picks',
      '.orders',
      '.ord-destination',
      '.ord-roster',
      '.ord-totals',
      '.ord-review',
      '.ord-choices:has(.ord-target)',
      '.sky',
      '.sky-right',
      '.sky-left',
      '#cinema',
    ]) {
      const item = document.querySelector(id);
      if (item && (item.scrollWidth - item.clientWidth > 1 || item.scrollHeight - item.clientHeight > 2))
        bad.push(
          id + ' ' + (item.scrollWidth - item.clientWidth) + '×' + (item.scrollHeight - item.clientHeight),
        );
    }
    return bad;
  });
  console.log(key, issues.length ? 'overflow ' + issues.join(', ') : 'fits');
};
const click = (act) =>
  page
    .locator('[data-act="' + act + '"]:visible')
    .first()
    .click();
const select = async (nation) => {
  await page.locator('#search').fill(nation);
  await page.locator('#search').press('Enter');
  await page.waitForTimeout(570);
};
const worldKey = 'atlas-command.world.v1';
const load = async () => {
  await page.goto(pathToFileURL('web/atlas.html').href);
  await page.waitForSelector('#loader[hidden]', { state: 'attached' });
  await page.waitForTimeout(280);
};
const setState = async (fn, arg = null) => {
  const world = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), worldKey);
  const edited = await page.evaluate(fn, { world, arg });
  await page.evaluate(
    ({ key, w }) => {
      if (w.s && !AtlasStrategy.valid(w.s)) throw new Error('Invalid preview setup');
      sessionStorage.setItem('preview-world', JSON.stringify(w));
    },
    { key: worldKey, w: edited },
  );
  await page.addInitScript((key) => {
    const stored = sessionStorage.getItem('preview-world');
    if (stored) localStorage.setItem(key, stored);
    sessionStorage.removeItem('preview-world');
  }, worldKey);
  await page.reload();
  await page.waitForSelector('#loader[hidden]', { state: 'attached' });
};
try {
  await load();
  if (['base', 'hud', 'atlas', 'campaign', 'trial'].includes(mode)) await snap('start');
  if (mode === 'orbit') {
    await click('globe');
    await snap('france', 600);
    await click('plus');
    await click('plus');
    await snap('zoomed');
    await click('layer:Terrain');
    await snap('relief');
    await click('layer:Political');
    await click('globe');
  }
  if (mode === 'gestures') {
    await snap('initial');
    for (const mode of ['swipe', 'pinch', 'twist', 'reset', 'swipe', 'pinch']) {
      if (mode === 'reset') {
        await click('world');
        await snap('whole', 630);
        continue;
      }
      const stats = await page.evaluate(async (mode) => {
        const map = document.querySelector('#details');
        const box = map.getBoundingClientRect();
        const args = {
          bubbles: true,
          cancelable: true,
          clientX: innerWidth * 0.6,
          clientY: box.top + box.height * 0.5,
        };
        const gesture = (k, opts) =>
          map.dispatchEvent(
            Object.assign(
              new Event('gesture' + k, { cancelable: true }),
              { clientX: args.clientX, clientY: args.clientY },
              opts,
            ),
          );
        const times = [],
          slow = [];
        let prev = performance.now(),
          handled = 0;
        if (mode !== 'swipe') gesture('start', { scale: 1, rotation: 0 });
        for (let i = 0; i < 75; i++) {
          const now = await new Promise(requestAnimationFrame);
          if (i > 1) {
            times.push(now - prev);
            if (now - prev > 42) slow.push([i, Math.round(now - prev)]);
          }
          prev = now;
          const e =
            mode === 'swipe'
              ? map.dispatchEvent(
                  new WheelEvent('wheel', { ...args, deltaX: 3.3, deltaY: Math.sin(i / 17) * 1.37 }),
                )
              : gesture('change', {
                  scale: mode === 'pinch' ? Math.pow(2, i / 46) : 1,
                  rotation: mode === 'twist' ? i * 0.6 : 0,
                });
          if (!e) handled++;
        }
        if (mode !== 'swipe') gesture('end', {});
        const hz = (1000 * times.length) / times.reduce((a, b) => a + b, 0);
        times.sort((a, b) => a - b);
        return {
          hz: Math.round(hz),
          ms95: Math.round(times[Math.floor(times.length * 0.95)]),
          max: Math.round(times.at(-1)),
          handled,
          slow: JSON.stringify(slow),
        };
      }, mode);
      console.log(mode, stats);
      await snap(mode, 290);
    }
  }
  if (mode === 'photo') {
    await click('drill');
    await page.waitForSelector('#cinema canvas');
    const film = (cmd) => page.locator('[data-film="' + cmd + '"]').click();
    const scrub = (v) =>
      page.locator('#cinema input').evaluate((e, v) => {
        e.value = v;
        e.dispatchEvent(new Event('input'));
      }, v);
    await scrub(389);
    await snap('film');
    await film('photo');
    await snap('full');
    const area = page.locator('.film-screen');
    await area.hover();
    await page.mouse.down();
    await page.mouse.move(637, 406, { steps: 16 });
    await page.mouse.up();
    await area.evaluate((e) => {
      e.dispatchEvent(
        new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -29, ctrlKey: true }),
      );
    });
    await snap('tilt');
    const save = page.waitForEvent('download');
    await film('snapshot');
    const image = await save;
    console.log('saved', image.suggestedFilename());
    await image.saveAs(join(folder, 'photo.png'));
    await film('reset');
    await page.keyboard.press('Escape');
    await snap('reset');
    await film('continue');
  }
  if (mode === 'posters') {
    await click('drill');
    for (let i = 0; i < 4; i++) {
      if (i) await page.locator('#cinema select').selectOption(String(i));
      await page.waitForSelector('#cinema canvas');
      await page.waitForTimeout(200);
      for (const pos of [
        [395, 520],
        [405, 563],
        [308, 430, 508],
        [317, 500, 701],
      ][i]) {
        await page.locator('#cinema input').evaluate((e, v) => {
          e.value = v;
          e.dispatchEvent(new Event('input'));
        }, pos);
        await page.waitForTimeout(120);
        await page.locator('#cinema .film-screen').screenshot({ path: join(folder, i + '-' + pos + '.png') });
      }
    }
    await page.locator('[data-film=continue]').click();
  }
  if (mode === 'sites') {
    await snap('start');
    for (const code of [
      'FRA',
      'MEX',
      'GTM',
      'EGY',
      'CAN',
      'ITA',
      'AUS',
      'KOR',
      'CHN',
      'IND',
      'RUS',
      'DEU',
      'GBR',
      'JPN',
      'USA',
      'BRA',
      'GRC',
      'BLZ',
      'VNM',
    ]) {
      await select(code);
      if (['FRA', 'MEX', 'GTM', 'EGY', 'JPN'].includes(code)) await snap(code + '-map', 330);
      await click('drill');
      await page.waitForSelector('#cinema canvas');
      await page.locator('#cinema input').evaluate((e) => {
        e.value = 305;
        e.dispatchEvent(new Event('input'));
      });
      await page.waitForTimeout(185);
      await page.locator('#cinema .film-screen').screenshot({ path: join(folder, code + '.png') });
      await page.locator('[data-film=continue]').click();
    }
  }
  if (mode === 'trial') {
    await click('drill');
    await page.waitForSelector('#cinema canvas');
    for (const [key, pos] of [
      ['swords', 395],
      ['result', 888],
    ]) {
      await page.locator('#cinema input').evaluate((e, v) => {
        e.value = v;
        e.dispatchEvent(new Event('input'));
      }, pos);
      await snap(key, 390);
    }
    await page.locator('[data-film=continue]').click();
    console.log(
      'Trial created a campaign?',
      await page.evaluate((k) => !!JSON.parse(localStorage.getItem(k))?.s, worldKey),
    );
  }
  // A silent trailer made entirely from the game's replay controls. Scrub
  // rather than relying on a particular laptop's GPU to finish in 1/24s.
  if (mode === 'reel') {
    let frame = 0;
    for (const [country, exercise, first, last] of [
      ['France', 0, 0, 156],
      ['Egypt', 1, 38, 117],
      ['Japan', 2, 18, 126],
      ['Australia', 3, 31, 144],
    ]) {
      await select(country);
      await page.waitForTimeout(620);
      await click('drill');
      await page.waitForSelector('#cinema canvas');
      if (exercise) await page.selectOption('#cinema select', String(exercise));
      await page.waitForSelector('#cinema canvas');
      await page.waitForTimeout(250);
      const slider = page.locator('#cinema input');
      for (let i = first; i <= last; i++) {
        await slider.evaluate(
          async (e, v) => {
            e.value = v;
            e.dispatchEvent(new Event('input'));
            for (let k = 0; k < 4; k++) await new Promise(requestAnimationFrame);
          },
          Math.round((i * 1000) / 161),
        );
        await page.screenshot({
          path: join(folder, 'shot' + String(frame++).padStart(4, '0') + '.jpg'),
          quality: 93,
        });
      }
      console.log(country, frame);
      await page.locator('[data-film=continue]').click();
    }
  }
  if (mode === 'atlas') {
    await click('world');
    await snap('world', 620);
    await select('Germany');
    await snap('europe');
    await select('United States');
    await snap('us');
    await select('China');
    await snap('china');
    await select('Brazil');
    await snap('brazil');
  }
  await select('Mexico');
  await click('lead');
  await click('pause');
  if (mode === 'inspect') {
    await click('units');
    await page.click('[data-order="percent:50"]');
    await page.click('[data-order="choose"]');
    await page.waitForSelector('.map-portion');
    const here = await page.evaluate(() => {
      const map = document.querySelector('#details');
      const view = map.getBoundingClientRect();
      for (let y = 165; y < view.height - 30; y += 21) {
        for (let x = view.width * 0.46; x < view.width - 80; x += 21) {
          map.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y + view.top }));
          const tip = document.querySelector('#hover:not([hidden]) .trip-estimate');
          if (tip && tip.textContent.includes('influence')) return [x, y + view.top];
        }
      }
    });
    if (!here) throw new Error('No route preview found');
    await page.mouse.move(...here);
    await snap('offer');
    console.log('Offer', await page.textContent('#hover'));
    await page.mouse.click(...here);
    await snap('review', 650);
    console.log('Review', await page.textContent('#route'));
    await click('cancelMove');
    await snap('cancelled');
  }
  if (mode === 'recap') {
    await click('news');
    await snap('news');
    await click('recap:news');
    await snap('start');
    await click('close');
    await setState(({ world: w }) => {
      for (let i = 0; i < 94; i++) {
        AtlasStrategy.tick(w.s);
        const map = w.s.owners.map((o) => o + 1).join('');
        if (map !== w.mapLog.at(-1).map) w.mapLog.push({ day: w.s.day, map });
      }
      return w;
    });
    await click('standings');
    await click('recap:standings');
    await snap('timeline');
    const download = page.waitForEvent('download');
    await page.click('[data-day=save]');
    await (await download).saveAs(join(folder, 'print.png'));
    await page.click('[data-day=play]');
    await snap('play', 1400);
    await page.click('.recap [data-act=standings]');
    await snap('back');
    await click('close');
  }
  if (mode === 'choose') {
    const command = (k) => page.locator('[data-order="' + k + '"]').click();
    await click('units');
    await snap('open');
    await command('percent:50');
    await page.locator('.ord-grid button').first().click();
    await snap('first');
    await command('swap:1');
    await snap('next');
    await command('swap:-1');
    await command('untarget');
    await command('list:1');
    await snap('defend');
    await click('close');
    await setState(({ world: w }) => {
      const s = w.s;
      for (let i = 0; i < 29; i++) if (s.owners[i] === -1) s.owners[i] = 0;
      const id = (c) => DungeonCampaign.NATIONS.find((n) => n.code === c).id;
      s.owners[id('USA')] = 0;
      if (s.owners[id('CAN')] < 1) s.owners[id('CAN')] = 1;
      s.warnings = [{ owner: s.owners[id('CAN')], target: id('USA'), due: s.day + 3 }];
      return w;
    });
    await click('units');
    await snap('urgent');
    await command('list:1');
    await snap('countries');
    await command('page:1');
    await snap('turn');
    await command('list:0');
    await snap('front');
    await command('percent:50');
    await command('choose');
    await snap('shortcuts');
  }
  if (mode === 'wonders') {
    await click('goals');
    await snap('locked');
    await click('great');
    await snap('preview');
    await click('close');
    await setState(({ world: w }) => {
      const s = w.s;
      for (const code of ['GTM', 'USA', 'HND', 'BLZ', 'SLV'])
        s.owners[DungeonCampaign.NATIONS.find((n) => n.code === code).id] = 0;
      s.points = 480;
      s.day = 12;
      s.reserves = 1;
      return w;
    });
    await click('goals');
    await snap('goals');
    await click('great');
    await snap('choose');
    await click('ambition:rail');
    await snap('active');
    await page.locator('.wonder.active .full').click();
    await snap('project');
    for (const key of ['rail', 'airport', 'harbor']) {
      await page.locator('[data-project="' + key + '"]').click();
      if (await page.locator('.route-compare').count()) {
        await page.locator('.route-compare').click();
        await snap(key + 'Map');
        await page.locator('.route-options button').click();
      }
    }
    await click('close');
    await setState(({ world: w }) => {
      const s = w.s;
      for (const project of AtlasStrategy.greatProjects(s))
        for (const st of project.plan) s.countries[st.id].built.push(project.key);
      AtlasStrategy.tick(s);
      return w;
    });
    await click('goals');
    await click('great');
    await snap('reward');
    await click('ambition:university');
    await snap('both');
    await click('landmark:university');
    await snap('stars', 3100);
    await click('goals');
    await click('great');
    await click('landmark:rail');
    await snap('ride', 690);
    await snap('express', 2350);
    await snap('carriage', 2700);
    await click('minus');
    await snap('halt');
  }
  if (mode === 'orbit') {
    await click('globe');
    await snap('americas', 450);
    await select('Indonesia');
    await snap('asia', 470);
    await select('New Zealand');
    await snap('pacific', 500);
    await click('layer:Terrain');
    await snap('ice');
  }
  if (mode === 'ship') {
    await click('skyship');
    await snap('hangar', 660);
    const ship = (key) => page.locator('[data-sky="' + key + '"]').click();
    await ship('log');
    await snap('passport');
    await ship('back');
    await ship('mail');
    const { skyQuestion } = await import('../atlas/skyship.mjs');
    const state = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), worldKey);
    for (let i = 0; i < 3; i++) {
      const w = await state();
      const q = skyQuestion(w.ship, w.s.home, w.s.owners.length);
      await snap('mail' + i);
      if (i === 1) {
        await ship('answer' + q.values.findIndex((n) => n !== q.answer));
        await snap('tryAgain');
      }
      await ship('answer' + q.values.indexOf(q.answer));
      if (i === 2) await snap('finished');
      await ship('next');
    }
    await ship('festival');
    await ship('fly');
    await page.locator('#cinema input').evaluate((e) => {
      e.value = 500;
      e.dispatchEvent(new Event('input'));
    });
    await snap('flight');
    await page.locator('[data-film=continue]').click();
    await snap('delivered', 410);
    console.log((await state()).ship);
    await click('close');
    await click('build');
    await click('buy:city');
    await click('pause');
    await click('skyship');
    await snap('builders');
    await ship('fly');
    await page.locator('[data-film=continue]').click();
    await snap('depleted');
    const w = await state();
    console.log(w.ship, w.s.countries[w.s.home]);
  }
  if (mode === 'layout') {
    const check = async (tag) => {
      const result = await page.evaluate(() => {
        const issues = [];
        const read = (s) => document.querySelector(s);
        const box = (s) => read(s)?.getBoundingClientRect();
        const ids = [
          '#bar',
          '#view',
          '#panel',
          '#left',
          '#clock',
          '#layers',
          '#news',
          '#overview',
          '#mission',
          '#controls',
          '.brand',
          '#actions',
          '#status',
        ];
        for (const s of ids) {
          const el = read(s),
            a = box(s);
          if (!el || !a.width) continue;
          if (a.right > innerWidth + 1 || a.bottom > innerHeight + 1 || a.x < -1 || a.y < -1)
            issues.push('outside ' + s);
          if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
            issues.push(
              'overflow ' +
                s +
                ' ' +
                (el.scrollWidth - el.clientWidth) +
                'x' +
                (el.scrollHeight - el.clientHeight),
            );
        }
        const nodes = ids.slice(3);
        nodes.forEach((s, i) => {
          for (const other of nodes.slice(i + 1)) {
            const a = box(s),
              b = box(other);
            if (
              a?.width &&
              b?.width &&
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
            )
              issues.push(s + ' overlaps ' + other);
          }
        });
        return issues;
      });
      if (result.length) console.log(tag, result.join(', '));
    };
    for (const long of [false, true]) {
      if (long) {
        await setState(({ world: w }) => {
          w.s.factions[0].name = 'The Sapphire Kingdom';
          w.s.points = 124837;
          w.s.influence = 45;
          return w;
        });
        await select('United Kingdom');
      }
      for (const [width, height] of [
        [900, 535],
        [960, 560],
        [965, 562],
        [1024, 540],
        [1072, 639],
        [1100, 615],
        [1130, 650],
        [1190, 628],
        [1246, 665],
        [1252, 710],
        [1280, 720],
        [1344, 730],
        [1371, 820],
        [1440, 784],
        [1452, 850],
        [1512, 909],
        [1680, 945],
        [1920, 1080],
      ]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(95);
        await check((long ? 'long' : 'mex') + width);
      }
    }
    await page.setViewportSize({ width, height });
  }
  if (mode === 'directory') {
    await click('front');
    await snap('front');
    await page.locator('.country-query input').fill('Belmopan');
    await page.locator('.country-query input').press('Enter');
    await snap('near');
    await click('goals');
    await click('partners');
    await snap('partners');
    await page.locator('[data-page="1"]').click();
    await snap('second');
    await page.locator('.country-query input').fill('London');
    await snap('search');
    await page.locator('.country-query input').press('Enter');
    await snap('pact');
    await click('agree:trade');
    await click('pause');
    await snap('far');
    await click('pact');
    await click('treaties');
    await snap('signed');
  }
  if (mode === 'menus') {
    for (const action of [
      'settings',
      'news',
      'goals',
      'policy',
      'citizens',
      'command',
      'standings',
      'income',
      'guide',
    ]) {
      if (action === 'command') await page.keyboard.press('d');
      else await click(action);
      await snap(action);
      if (action === 'guide') {
        for (const topic of [
          'orders',
          'map',
          'build',
          'sky',
          'defense',
          'people',
          'battle',
          'peace',
          'math',
        ]) {
          await click('guide:' + topic);
          await snap('guide-' + topic, 75);
          console.log(
            'article scroll',
            await page.locator('article').evaluate((a) => a.scrollHeight - a.clientHeight),
          );
        }
        await page.locator('details summary').first().click();
        await snap('guide-open');
      }
      if (action === 'news') {
        await click('drill:3');
        await snap('harbor', 420);
        await page.locator('[data-film=continue]').click();
      }
      await click('close');
    }
  }
  if (mode === 'late') {
    await setState(({ world: w }) => {
      const s = w.s;
      for (const code of ['USA', 'GTM', 'BLZ', 'HND', 'SLV', 'CRI', 'NIC', 'PAN']) {
        const id = DungeonCampaign.NATIONS.find((n) => n.code === code).id;
        if (s.owners[id] === -1) s.owners[id] = 0;
      }
      AtlasStrategy.tick(s, 97);
      return w;
    });
    await click('world');
    await snap('empires', 580);
    await click('names');
    await snap('countries');
    await click('names');
    await click('empire');
    await snap('holdings', 400);
    await select('France');
    await snap('front', 320);
  }
  if (mode === 'journey') {
    await click('units');
    await page.locator('[data-order=all]').click();
    await page.locator('[data-order=choose]').click();
    await select('Guatemala');
    await snap('order');
    await click('sendOrder');
    await page.waitForTimeout(3100);
    await click('pause');
    await snap('progress');
    await click('world');
    await click('news');
    await snap('dispatch');
    await page.locator('[data-act^="track:"]:visible').last().click();
    await snap('track');
    await click('speed:4');
    await page.waitForSelector('#cinema canvas');
    await snap('arrival', 2150);
    await page.locator('[data-film=continue]').click();
    await snap('glow', 377);
    await click('pause');
    await click('news');
    await snap('won');
  }
  if (mode === 'campaign') {
    await snap('mexico');
    await click('world');
    await snap('world', 620);
    await select('France');
    await click('focus');
    await snap('france');
    await click('home');
    await click('units');
    await page.locator('[data-order=all]').click();
    await page.locator('[data-order=choose]').click();
    await select('Guatemala');
    await snap('route');
    await click('sendOrder');
    await click('pause');
    await snap('path');
    await click('minus');
    await snap('wide');
    await click('globe');
    await snap('globe');
  }
  if (mode === 'battle' || mode === 'cinema') {
    await click('news');
    await click('drill:0');
    const seek = async (value, key) => {
      await page.locator('#cinema input').evaluate((e, x) => {
        e.value = x;
        e.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);
      await snap(key, 170);
    };
    await page.waitForTimeout(450);
    await seek(195, 'shot');
    await seek(248, 'missile');
    await seek(292, 'burst');
    await seek(378, 'clash');
    await seek(395, 'hit');
    await seek(475, 'attack');
    await seek(756, 'end');
    await page.locator('[data-film=camera]').click();
    await seek(379, 'birds');
    await page.locator('[data-film=camera]').click();
    await seek(393, 'close');
    if (mode === 'battle') {
      const perf = await page.evaluate(async () => {
        const start = performance.now(),
          v = document.querySelector('#cinema input');
        document.querySelector('[data-film=restart]').click();
        const frames = new Set();
        let n = 0;
        let last = 0,
          slow = 0;
        while (performance.now() - start < 2900) {
          const now = await new Promise(requestAnimationFrame);
          if (last) slow = Math.max(slow, now - last);
          last = now;
          frames.add(v.value);
          n++;
        }
        return { actualHz: frames.size / 2.9, browserHz: n / 2.9, slowest: slow };
      });
      console.log(perf);
      for (const [i, pos] of [
        [1, 386],
        [2, 293],
        [3, 372],
      ]) {
        await page.locator('#cinema select').selectOption(String(i));
        await page.waitForFunction(
          (i) =>
            document.querySelector('#cinema select')?.value === String(i) &&
            document.querySelector('#cinema canvas'),
          i,
        );
        await seek(pos, 'drill' + i);
      }
    }
    await page.locator('[data-film=continue]').click();
    await click('close');
    if (mode === 'cinema') {
      await setState(({ world: w }) => {
        w.historyLog = ['CAN', 'EGY', 'CUB', 'ITA', 'GTM'].map((code, k) => ({
          day: w.s.day,
          country: DungeonCampaign.NATIONS.find((n) => n.code === code).id,
          kind: k === 1 || k === 3 ? 'defense' : 'attack',
          owner: k === 4 ? -1 : 1,
          water: k === 2,
          won: k !== 1,
          us: k === 1 ? [0, 0, 0, 0] : k === 2 ? [0, 0, 1, 2] : k === 4 ? [1, 0, 0, 0] : [4, 1, 1, 0],
          them: k === 4 ? [0, 0, 0, 0] : k === 2 ? [1, 1, 1, 1] : [3, 1, 0, 0],
          lost: 0,
          enemyLost: 0,
        }));
        return w;
      });
      await click('news');
      await snap('news');
      for (let i = 0; i < 5; i++) {
        await click('replay:' + i);
        await seek(320, 'scene' + i);
        await page.locator('[data-film=continue]').click();
      }
    }
  }
  if (mode === 'army') {
    await snap('nation');
    await setState(({ world: w }) => {
      const s = w.s;
      s.points = 100000;
      const us = DungeonCampaign.NATIONS.find((n) => n.code === 'USA').id;
      const gt = DungeonCampaign.NATIONS.find((n) => n.code === 'GTM').id;
      s.owners[us] = 0;
      for (const site of [s.home, us]) {
        s.countries[site].built = Object.keys(AtlasStrategy.BUILDINGS);
        AtlasStrategy.trainBatch(
          s,
          site,
          { infantry: 350, tank: 75, jet: 50, ship: 25 },
          site === us ? 'new' : null,
        );
      }
      w.selected = gt;
      return w;
    });
    await click('direct');
    await snap('auto');
    const cost = await page.locator('#ord-slider').evaluate((e) => {
      const timings = [];
      for (let i = 0; i < 60; i++) {
        e.value = String(Math.floor(((i + 1) * Number(e.max)) / 60));
        const t = performance.now();
        e.dispatchEvent(new Event('input'));
        timings.push(performance.now() - t);
      }
      timings.sort((a, b) => a - b);
      return { medianMs: timings[30], p95Ms: timings[56] };
    });
    console.log('Slider input processing', cost);
    await page.locator('[data-order="percent:50"]').click();
    await snap('half');
    await page.locator('#ord-source').selectOption({ index: 1 });
    await snap('single');
    await page.locator('[data-order="details"]').click();
    await snap('bySite');
    await page.locator('[data-order^="openSite:"]').first().click();
    await snap('byId');
    await page.locator('[data-order="totals"]').click();
    await page.locator('[data-order="dispatch"]').click();
    await click('pause');
    await snap('dispatched');
  }
  if (mode === 'base' || mode === 'hud') {
    await snap('home');
    await click('build');
    await snap('build');
    await page.locator('[data-project="industry"]').click();
    await snap('industry');
    await page.locator('[data-base="train"]').click();
    await snap('train');
    await page.locator('[data-train="plus:infantry"]').click({ clickCount: 2 });
    await snap('two');
    await page.locator('[data-unlock="airport"]').click();
    await snap('unlock');
    await page.locator('[data-base="train"]').click();
    await page.locator('#train-confirm').click();
    await click('pause');
    await snap('trained');
    await select('Guatemala');
    await snap('rival');
    await click('direct');
    await snap('orders');
    await click('close');
    await setState(({ world: w }) => {
      const s = w.s;
      s.points = 100000;
      s.countries[s.home].built = Object.keys(AtlasStrategy.BUILDINGS);
      s.countries[s.home].happiness = 86;
      w.selected = s.home;
      return w;
    });
    await click('train');
    for (const type of ['infantry', 'tank', 'jet', 'ship'])
      await page.locator('[data-train="five:' + type + '"]').click();
    await snap('mixed');
  }
} finally {
  await browser.close();
}
