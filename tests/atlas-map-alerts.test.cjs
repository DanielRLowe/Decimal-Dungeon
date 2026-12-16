const test = require('node:test');
const assert = require('node:assert/strict');
const { citizens } = require('../web/strategy.js');
let mapAlerts, alertBudget, moodHint;
test.before(async () => {
  ({ mapAlerts, alertBudget, moodHint } = await import('../atlas/map-alerts.mjs'));
});

const campaign = () => ({
  s: {
    countries: Array.from({ length: 88 }, (_, id) => ({
      happiness: id < 70 ? 30 : id < 79 ? 80 : 50,
      unrest: id < 70 ? 2 : 0,
      moodDays: 12,
      rebels: 0,
    })),
    owners: Array(88).fill(0),
  },
  layer: 'Political',
  selected: 71,
});
const view = { w: 1024, h: 540, scale: 1.5 };
const rows = (items) => new Map(items.map((b) => [b.id, b]));
const alerts = (data, warnings = [], pockets = []) =>
  mapAlerts(data, rows(warnings), rows(pockets), citizens);
function painted(items, budget, fits = () => true) {
  return items.flatMap((item) => {
    if (!budget.allows(item) || !fits(item)) return [];
    budget.placed(item);
    return [item.id];
  });
}

test('88 countries and 70 urgent alerts still leave room for the selected country, challenges and rebels', () => {
  const data = campaign();
  Object.assign(data.s.countries[0], { unrest: 0, rebels: 5 });
  Object.assign(data.s.countries[19], { unrest: 1 });
  Object.assign(data.s.countries[29], { unrest: 1, moodDays: 1 });
  Object.assign(data.s.countries[15], { unrest: 2, moodDays: 3, happiness: 22 });
  Object.assign(data.s.countries[14], { unrest: 2, moodDays: 3, happiness: 25 });
  const list = alerts(
    data,
    [
      { id: 32, due: 7 },
      { id: 36, due: 9 },
      { id: 70, due: 10 },
      { id: 5, due: null },
    ],
    [
      { id: 93, eligible: true },
      { id: 94, eligible: false },
    ],
  );
  assert.equal(new Set(list.map((b) => b.id)).size, list.length);
  const expected = [32, 36, 70, 0, 71, 29, 19, 15, 93];
  assert.deepEqual(painted(list, alertBudget(data, view)), expected);
  assert.deepEqual(painted(list, alertBudget(data, { ...view, scale: 30 }, 1)), expected);
  const hidden = painted(list, alertBudget(data, view), (item) => item.id !== 29);
  assert.deepEqual(hidden, [32, 36, 70, 0, 71, 19, 15, 14, 93]);
});

test('quiet recoveries and stars appear locally, with no stampede of alerts at world zoom', () => {
  const data = campaign();
  data.s.countries.forEach((c) => {
    if (c.unrest) c.happiness = 37;
  });
  data.s.owners[5] = 1;
  data.s.owners[73] = -1;
  const list = alerts(data);
  assert.deepEqual(painted(list, alertBudget(data, view)), [71]);
  assert.equal(painted(list, alertBudget(data, view, 4)).length, 10);
  assert.equal(painted(list, alertBudget(data, { ...view, scale: 13 })).length, 77);
  data.selected = 3;
  assert.deepEqual(painted(alerts(data), alertBudget(data, view)), [3]);
  data.bordersOnly = true;
  assert.deepEqual(painted(alerts(data), alertBudget(data, { ...view, scale: 35 })), [3]);
  assert.deepEqual(alerts({ s: null }), []);
});

test('country hints match the recovery rule, even on the very last check', () => {
  const c = { unrest: 1, happiness: 36, moodDays: 1 };
  const hint = () => moodHint(c, citizens.urgent);
  assert.equal(hint(), 'Recovering in peace · Next check in 1 day');
  c.happiness = 35;
  assert.equal(hint(), 'Unrest · 1 recovery check left');
  c.unrest = 0;
  c.rebels = 2;
  assert.equal(hint(), '2 rebels · Click to reclaim');
  c.rebels = 0;
  c.happiness = 85;
  assert.equal(hint(), 'Golden Age · +25% production');
  c.happiness = 50;
  assert.equal(hint(), undefined);
});
