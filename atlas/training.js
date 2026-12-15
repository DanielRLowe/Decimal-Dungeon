const S = AtlasStrategy;
const types = Object.keys(S.TROOPS);
const units = (n) => n + (n === 1 ? ' unit' : ' units');

// Max fills only this row, keeping every other quantity in the order.
export function trainingMax(s, id, type, quantities) {
  if (!S.canTrain(s, id, type).ok) return 0;
  let points = Math.floor(s.points * S.citizens.rate(s.countries[id]));
  let slots = S.TRAIN_LIMIT;
  for (const other of types) {
    if (other === type) continue;
    const n = quantities[other] ?? 0;
    if (!Number.isSafeInteger(n) || n < 0) return 0;
    points -= n * S.TROOPS[other].cost;
    slots -= n;
  }
  return Math.max(0, Math.min(slots, Math.floor(points / S.TROOPS[type].cost)));
}

export function openTraining({
  s,
  id,
  selected,
  name,
  show,
  html,
  btn,
  icon,
  piece,
  group,
  modal,
  dialog,
  confirm,
}) {
  const recommended = s.owners[selected] === 0 ? null : S.matchup(s, selected).counter;
  const milestone = S.goals(s).find((goal) => goal.name === 'New recruits' && !goal.done);
  const sites = DungeonCampaign.NATIONS.filter((n) => s.owners[n.id] === 0)
    .sort((a, b) => name(a.id).localeCompare(name(b.id)))
    .map((n) => `<option value="${n.id}" ${n.id === id ? 'selected' : ''}>${show(n.id)}</option>`)
    .join('');
  const groups = s.squads
    .map((g) => `<option value="${g.id}">${html(g.name)}${g.guard ? ' · On guard' : ''}</option>`)
    .join('');
  const ready = Object.fromEntries(types.map((k) => [k, 0]));
  for (const u of s.units) if (!u.owner && !u.transit && !u.move) ready[u.type]++;

  function card(type) {
    const t = S.TROOPS[type];
    const weak = types.find((k) => S.TROOPS[k].beats === type);
    const step = (key, text, action) =>
      `<button type="button" class="secondary" data-train="${key}:${type}" aria-label="${action} · ${t.name}">${text}</button>`;
    return `<div class="train-row" data-type="${type}">
      ${piece(type)}
      <div class="train-kind">
        <b>${t.name}</b> <small>· ${ready[type]} ready</small>
        <small>Bonus vs ${group[t.beats]} · Weak vs ${group[weak]}</small>
        ${recommended === type ? '<small class="gold">Bonus in ' + show(selected) + '</small>' : ''}
      </div>
      <div class="train-price">${icon('Coins')} ${t.cost}<small>each</small></div>
      <small class="train-requirement"></small>
      <div class="train-step">
        ${step('minus', icon('Minus'), 'Remove one')}
        <input id="train-${type}" type="text" inputmode="numeric" autocomplete="off" maxlength="6" value="0" aria-label="${t.name} quantity">
        ${step('plus', icon('Plus'), 'Add one')}
        ${step('five', '+5', 'Add five')}
        ${step('max', 'Max', 'Maximum')}
      </div>
    </div>`;
  }
  modal(
    'Train troops',
    `
    <section class="training">
      <div class="train-fields">
        <label>Training location<select id="train-site">${sites}</select></label>
        <label>Assign to<select id="train-group">
          <option value="">No group</option><option value="new"></option>${groups}
        </select></label>
      </div>
      <div class="train-budget">
        <b>${icon('Coins')} ${s.points.toLocaleString()} points available</b>
        <small>Max uses your remaining budget · Up to ${S.TRAIN_LIMIT} per order</small>
      </div>
      <small id="train-mood"></small>
      <div class="train-kinds">${types.map(card).join('')}</div>
      <div class="train-checkout">
        <div aria-live="polite" aria-atomic="true">
          <b id="train-cost"></b>
          <small id="train-note"></small>
        </div>
        <button type="button" id="train-confirm" class="primary" disabled>Train troops</button>
      </div>
      <div class="row between">
        ${btn('units', icon('Shield') + ' All units', 'textlink')}
        ${btn('facilities:' + id, icon('Hammer') + ' Build here', 'textlink')}
      </div>
    </section>`,
  );
  const root = dialog.querySelector('.training');
  const el = (selector) => root.querySelector(selector);
  const input = (type) => el('#train-' + type);
  const site = el('#train-site');
  const assign = el('#train-group');
  const submit = el('#train-confirm');
  const squad = () => (assign.value === 'new' ? 'new' : assign.value ? Number(assign.value) : null);
  const quantities = () =>
    Object.fromEntries(
      types.map((type) => {
        const value = input(type).value.trim();
        return [type, /^\d*$/.test(value) ? Number(value) : NaN];
      }),
    );

  function refresh() {
    const counts = quantities();
    const plan = S.previewTraining(s, id, counts, squad());
    let cost = 0;
    for (const type of types) {
      const count = counts[type];
      const row = el('[data-type="' + type + '"]');
      const max = trainingMax(s, id, type, counts);
      const control = (key) => row.querySelector('[data-train="' + key + ':' + type + '"]');
      control('minus').disabled = !count;
      control('plus').disabled = !(count < max);
      control('five').disabled = !(count + 5 <= max);
      control('max').disabled = max === count || !max;
      control('max').title = 'Set to ' + units(max);
      row.classList.toggle('training-selected', count > 0);
      cost += count * S.TROOPS[type].cost;
    }
    cost = S.citizens.price(s, id, cost);
    const reward =
      plan.ok && milestone && milestone.current + plan.count >= milestone.target ? milestone.points : 0;
    const left = s.points - cost + reward;
    el('#train-cost').textContent = Number.isFinite(cost)
      ? 'Total ' +
        cost.toLocaleString() +
        ' points' +
        (left >= 0 ? ' · ' + left.toLocaleString() + ' left' : '') +
        (reward ? ' after +' + reward + ' reward' : '')
      : 'Check quantities';
    const note = el('#train-note');
    note.classList.toggle('danger', !plan.ok && cost !== 0);
    note.textContent = !plan.ok
      ? plan.reason
      : s.squads.find((g) => g.id === squad())?.guard
        ? 'New units join guard duty on the next game day.'
        : 'Ready in ' + name(id) + ' as soon as you confirm.';
    submit.disabled = !plan.ok;
    submit.textContent = plan.ok ? 'Train ' + units(plan.count) : 'Train troops';
  }

  function changeSite() {
    id = Number(site.value);
    const c = s.countries[id],
      rate = S.citizens.rate(c);
    el('#train-mood').textContent =
      rate === 1
        ? ''
        : S.citizens.tier(c) +
          (rate > 1
            ? ' · Train 25% more per point. Only the total rounds up.'
            : ' · Training costs twice as much here.');
    assign.querySelector('[value="new"]').textContent = 'New group · ' + S.trainingName(s, id);
    el('[data-act^="facilities:"]').dataset.act = 'facilities:' + id;
    for (const type of types) {
      const row = el('[data-type="' + type + '"]');
      const check = S.canTrain(s, id, type);
      row.querySelector('.train-price').innerHTML =
        icon('Coins') + ' ' + S.TROOPS[type].cost / rate + '<small>each</small>';
      row.querySelector('.train-requirement').textContent = check.reason;
      row.querySelector('.train-requirement').hidden = check.ok;
      row.querySelector('.train-step').hidden = !check.ok;
      input(type).disabled = !check.ok;
      if (!check.ok) input(type).value = '0';
    }
    refresh();
  }

  site.onchange = changeSite;
  assign.onchange = refresh;
  for (const type of types) {
    const field = input(type);
    field.onfocus = () => field.select();
    field.oninput = refresh;
    field.onblur = () => {
      if (!field.value.trim()) field.value = '0';
    };
    field.onkeydown = (event) => {
      if (event.key === 'Enter' && !event.isComposing && !event.repeat) {
        event.preventDefault();
        submit.click();
      }
    };
  }
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-train]');
    if (!button || button.disabled) return;
    const [action, type] = button.dataset.train.split(':');
    const counts = quantities();
    input(type).value =
      action === 'max'
        ? trainingMax(s, id, type, counts)
        : counts[type] + { minus: -1, plus: 1, five: 5 }[action];
    refresh();
  });
  submit.onclick = () => confirm(id, quantities(), squad());
  changeSite();
}
