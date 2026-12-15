/* Opt in to a separate, temporary offline WebKit profile on development Macs.
   ATLAS_WEBKIT=1 node --test tests/atlas-learning-browser.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { exercise, answerProblem } = require('../web/atlas-learning.js');

test(
  'Offline WebKit learning, storage, retries, PIN, skill controls and both workbenches',
  { skip: !process.env.ATLAS_WEBKIT },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'atlas-learning-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const css = [
      'workbench',
      'lesson-board',
      'math-paper',
      'fraction-workmat',
      'atlas-learning',
      'atlas-multiply',
    ];
    const js = [
      'math',
      'place-value',
      'lesson-numbers',
      'lesson-space',
      'lessons',
      'math-paper',
      'fraction-workmat',
      'workbench',
      'lesson-models',
      'lesson-board',
      'atlas-place-value',
      'atlas-multiply',
      'atlas-learning',
    ];
    const files = [...css.map((id) => id + '.css'), ...js.map((id) => id + '.js')];
    for (const file of files) fs.copyFileSync(path.join(__dirname, '../web', file), path.join(dir, file));
    const html =
      '<!DOCTYPE html><html><head><meta charset="utf-8">' +
      css.map((id) => '<link rel="stylesheet" href="' + id + '.css">').join('') +
      js.map((id) => '<script src="' + id + '.js"></script>').join('') +
      '</head><body></body></html>';
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    const browser = await require('playwright').webkit.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1280, height: 780 } });
    await page.route(/^https?:/, (r) => r.abort());
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.setDefaultTimeout(3500);
    await page.goto(pathToFileURL(path.join(dir, 'index.html')).href);
    const open = () => page.evaluate(() => AtlasLearning.open());
    const brief = () =>
      page.evaluate(() =>
        AtlasLearning.briefing({
          id: 'test-1',
          label: 'Canada → USA',
          onSuccess: () => (window.approved = true),
        }),
      );
    const backup = () => page.evaluate(() => AtlasLearning.backup());
    const button = (name) => page.getByRole('button', { name, exact: true });
    await brief();
    const first = (await backup()).briefing;
    const problem = exercise(first);
    await page.locator('[data-paper-toggle]').click();
    await button('Type').click();
    await page.locator('textarea').fill('Remember the tenths digit');
    await button('Hint').click();
    await page.locator('.lc-input').fill('10000000');
    await page.locator('.lc-submit').click();
    await page.reload();
    await brief();
    assert.equal(await page.locator('textarea').inputValue(), 'Remember the tenths digit');
    assert.equal(await page.locator('.lc-input').inputValue(), '10000000');
    for (const step of problem.steps) {
      await page.locator('.lc-input').fill(String([step.answer].flat()[0]));
      await page.locator('.lc-submit').click();
    }
    assert.equal(await page.evaluate(() => window.approved), true);
    assert.equal((await backup()).history[0].independent, false);
    await open();
    await button('Parent report & settings').click();
    for (const box of await page.locator('input[type=password]').all()) await box.fill('1111');
    await button('Create PIN').click();
    await page.locator('select[aria-label="Campaign topic"]').selectOption('decimal-pairs');
    await button('Back to map').click();
    await page.evaluate(() => AtlasLearning.briefing({ id: 'test-2', label: 'Sample' }));
    for (const i of [0, 1]) await page.locator('button[data-index="' + i + '"]').click();
    await button('Use this pair').click();
    assert.equal(await page.evaluate(() => AtlasLearning.valid(AtlasLearning.backup())), true);
    await page.reload();
    await page.evaluate(() => AtlasLearning.briefing({ id: 'test-2', label: 'Sample' }));
    await page.locator('[data-stage="align"]').waitFor();
    await button('Back to map').click();
    await open();
    await button('Parent report & settings').click();
    await page.locator('input[type=password]').fill('1111');
    await button('Open report').click();
    await button('Use adaptive progression').click();
    await button('Back to practice').click();
    await button('Practice Add unlike fractions').click();
    await page.locator('.lc-board').waitFor();
    await page.locator('.al-example summary').click();
    assert.equal(await page.locator('.al-example li').count(), 3);
    await button('Back to map').click();

    // The original game's export button must produce an actual downloadable
    // learning file, independent of how Safari scopes storage for file URLs.
    for (const f of ['campaign-data', 'capitals', 'adventure', 'panels']) {
      await page.addScriptTag({ path: path.join(__dirname, '../web', f + '.js') });
    }
    await page.evaluate(() => {
      const game = DungeonAdventure.open(null);
      game.chooseCapital(34);
      game.invade(game.campaignView().frontier[0]);
      const r = game.startRound(DungeonMath.makeProblem);
      game.finishRound(r.id, {
        damage: 35,
        fullyWorked: true,
        independent: true,
        hints: 0,
        errors: {},
        answer: '1/10',
      });
      DungeonPanels.open('parent', game);
    });
    for (const box of await page.locator('input[type=password]').all()) await box.fill('7654');
    await button('Create PIN').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      button('Export learning for Atlas Command').click(),
    ]);
    const transfer = path.join(dir, download.suggestedFilename());
    await download.saveAs(transfer);
    const data = JSON.parse(fs.readFileSync(transfer, 'utf8'));
    assert.equal(data.kind, 'decimal-dungeon-learning');
    assert.equal(data.campaign, undefined);
    await page.reload();
    await open();
    await button('Parent report & settings').click();
    await page.locator('input[type=password]').fill('1111');
    await button('Open report').click();
    await page.locator('.al-import summary').click();
    await page.locator('.al-import input[type=file]').setInputFiles(transfer);
    await page.getByText('Imported 1 solution.', { exact: false }).waitFor();
    const combined = await backup();
    assert.equal(combined.history.length, 2);
    assert.equal(combined.history.filter((e) => e.legacy).length, 1);
    assert.notEqual(combined.pin.hash, data.pin.hash);
    await button('Back to map').click();
    const exercises = await page.evaluate(() => {
      let count = 0;
      const original = AtlasLearning.backup();
      const saved = AtlasLearning.backup();
      saved.briefing = null;
      for (const { id } of DungeonLessons.list)
        for (const level of [1, 2, 3]) {
          saved.settings.lessonId = id;
          saved.settings.difficulty = level;
          AtlasLearning.restore(saved);
          AtlasLearning.briefing({ id: 'sample', label: 'Tour' });
          const modal = document.querySelector('.atlas-learning[open]');
          if (!modal.querySelector('.lc-board,.wb-shell')) throw Error(id);
          modal.querySelector('[data-action=hint]').click();
          if (!AtlasLearning.valid(AtlasLearning.backup())) throw Error('Draft invalid for ' + id);
          modal.close();
          count++;
        }
      AtlasLearning.restore(original);
      return count;
    });
    assert.equal(exercises, 111);
    const practice = () => page.evaluate(() => AtlasLearning.practice());
    await practice();
    assert.equal(await page.locator('.al-setup input[type=number]').inputValue(), '10');
    assert.equal(await page.getByLabel('Answer only', { exact: true }).isChecked(), true);
    if (process.env.ATLAS_PRACTICE_PREVIEW)
      await page.screenshot({ path: path.join(process.env.ATLAS_PRACTICE_PREVIEW, 'practice.png') });
    await button('Start practice').click();
    await page.locator('.lc-input').fill('12345678');
    await button('Check answer').click();
    await button('Back to map').click();
    await page.reload();
    await practice();
    await button('Resume set').click();
    assert.equal(await page.locator('.lc-input').inputValue(), '12345678');
    for (let i = 0; i < 10; i++) {
      assert.equal(await page.locator('.al-title').textContent(), 'Problem ' + (i + 1) + ' of 10');
      const q = (await backup()).practiceSet.current;
      const step = answerProblem(q).steps[0],
        answer = String([step.answer].flat()[0]);
      if (step.choices) await button(answer).click();
      else await page.locator('.lc-input').fill(answer);
      await button('Check answer').click();
    }
    await page.getByText('10 of 10 solved', { exact: true }).waitFor();
    assert.equal((await backup()).history.filter((e) => e.answerOnly).length, 10);
    assert.equal((await backup()).history.filter((e) => e.answerOnly)[0].retries, 1);
    await button('New set').click();
    await page.locator('.al-setup input[type=number]').fill('1');
    await page.getByLabel('Practice topic').selectOption('decimal-three');
    await page.getByLabel('Show every step', { exact: true }).check();
    await button('Start practice').click();
    await page.locator('.wb-shell').waitFor();
    await button('Set options').click();
    await page.getByLabel('Answer only', { exact: true }).check();
    await page.getByLabel('Practice topic').selectOption('fraction-add');
    await button('Start practice').click();
    await button('Start new set').click();
    assert.equal(await page.locator('.lc-input').count(), 1);
    const q = (await backup()).practiceSet.current;
    await page.locator('.lc-input').fill(answerProblem(q).steps[0].answer);
    await button('Check answer').click();
    await page.getByText('1 of 1 solved', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => AtlasLearning.valid(AtlasLearning.backup())), true);
    await button('Return to map').click();
    await open();
    await button('Parent report & settings').click();
    await page.locator('input[type=password]').fill('1111');
    await button('Open report').click();
    await page.getByText('Practice sets · 2', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  },
);
