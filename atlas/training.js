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

export function trainingPanel(
  { s, id, selected, body, show, html, icon, miniature, labels, confirm },
  draft,
  unlock,
) {
  const recommended = s.owners[selected] === 0 ? null : S.matchup(s, selected).counter;
  const milestone = S.goals(s).find((goal) => goal.name === 'New recruits' && !goal.done);
  const c = s.countries[id],
    rate = S.citizens.rate(c);
  const mood =
    rate === 1 ? 'Ready right away' : rate > 1 ? 'Golden Age · 25% more per point' : 'Unrest · Double cost';
  const groups = s.squads
    .map((g) => `<option value="${g.id}">${html(g.name)}${g.guard ? ' · Guarding' : ''}</option>`)
    .join('');
  const ready = Object.fromEntries(types.map((k) => [k, 0]));
  for (const u of s.units) if (!u.owner && !u.transit && !u.move && u.country === id) ready[u.type]++;
  const el = (selector) => body.querySelector(selector);
  const input = (type) => el('#train-' + type);
  const step = (type, key, text, action) =>
    `<button type="button" class="secondary" data-train="${key}:${type}" aria-label="${action} · ${S.TROOPS[type].name}">${text}</button>`;
  function card(type) {
    const t = S.TROOPS[type];
    const available = S.canTrain(s, id, type);
    const requirement = t.requires && !c.built.includes(t.requires);
    const active = requirement && S.projects(c).find((p) => p.key === t.requires);
    const controls = requirement
      ? `<button class="secondary unlock" data-unlock="${t.requires}" type="button">
        ${icon(active ? 'Timer' : 'LockKeyhole')} ${active ? labels[t.requires] + ' · ' + active.days + 'd left' : 'View ' + labels[t.requires]} ${icon('ChevronRight')}
      </button>`
      : !available.ok
        ? `<small class="train-short">${html(available.reason)}</small>`
        : '';
    return `<div class="base-card train-row ${!available.ok ? 'locked' : ''}" data-type="${type}">
      <div class="train-art">${miniature(type)}
        <div><b>${t.name}</b>
        <span class="gold">${icon('Coins')} ${+(t.cost / rate).toFixed(1)} each</span>
        <small class="${recommended === type ? 'aqua' : ''}">${recommended === type ? 'Bonus in ' + show(selected) : 'Strong vs ' + S.TROOPS[t.beats].name.toLowerCase()}</small>
        <small>${ready[type]} ready here</small></div>
      </div>
      ${controls}
      <div class="train-step" ${!available.ok ? 'hidden' : ''}>
        ${step(type, 'minus', icon('Minus'), 'Remove one')}
        <input id="train-${type}" type="text" inputmode="numeric" autocomplete="off" maxlength="6" value="${html(draft[type] ?? '0')}" aria-label="${t.name} quantity" ${!available.ok ? 'disabled' : ''}>
        ${step(type, 'plus', icon('Plus'), 'Add one')}
        ${step(type, 'five', '+5', 'Add five')}
        ${step(type, 'max', 'Max', 'Maximum')}
      </div>
    </div>`;
  }
  body.innerHTML = `
    <section class="base-picks">
      <div class="base-instruction"><h3>How many?</h3><span>${mood}</span></div>
      <div class="base-grid training">${types.map(card).join('')}</div>
    </section>
    <section class="base-detail">
      <div class="base-info">
        <div class="eyebrow">Your order</div>
        <h2 id="train-size"></h2>
        <div id="train-breakdown"></div>
        <label for="train-group">Assign to
          <select id="train-group">
            <option value="">No group</option>
            <option value="new">New group · ${html(S.trainingName(s, id))}</option>
            ${groups}
          </select>
        </label>
      </div>
      <div class="base-finish">
        <div aria-live="polite" aria-atomic="true">
          <b id="train-cost"></b>
          <small id="train-note"></small>
        </div>
        <button type="button" id="train-confirm" class="primary full" disabled>Train troops</button>
      </div>
    </section>`;
  const assign = el('#train-group');
  assign.value = draft.group || '';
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
    draft.group = assign.value;
    let cost = 0,
      count = 0;
    const lines = [];
    for (const type of types) {
      const n = counts[type];
      const row = el('[data-type="' + type + '"]');
      const max = trainingMax(s, id, type, counts);
      const control = (key) => row.querySelector('[data-train="' + key + ':' + type + '"]');
      draft[type] = input(type).value;
      control('minus').disabled = !n;
      control('plus').disabled = !(n < max);
      control('five').disabled = !(n + 5 <= max);
      control('max').disabled = max === n || !max;
      control('max').title = 'Set to ' + units(max);
      row.classList.toggle('training-selected', n > 0);
      const subtotal = n * S.TROOPS[type].cost;
      if (n)
        lines.push(
          `<div><span>${n} × ${S.TROOPS[type].name}</span><b>${+(subtotal / rate).toFixed(1)}</b></div>`,
        );
      cost += subtotal;
      count += n;
    }
    cost = S.citizens.price(s, id, cost);
    const reward =
      plan.ok && milestone && milestone.current + plan.count >= milestone.target ? milestone.points : 0;
    const left = s.points - cost + reward;
    el('#train-size').textContent = Number.isFinite(count) ? units(count) : 'Check quantities';
    el('#train-breakdown').innerHTML =
      lines.join('') || '<p>Tap <b>+</b> to add a unit. Mix any types you like.</p>';
    el('#train-cost').textContent = Number.isFinite(cost)
      ? cost.toLocaleString() + ' points' + (left >= 0 ? ' · ' + left.toLocaleString() + ' left' : '')
      : '';
    const note = el('#train-note');
    note.classList.toggle('danger', !plan.ok && cost !== 0);
    note.textContent =
      !plan.ok && cost !== 0
        ? plan.reason
        : reward
          ? 'Includes a +' + reward + ' point goal reward!'
          : s.squads.find((g) => g.id === squad())?.guard
            ? 'Guard duty starts next game day.'
            : rate > 1
              ? 'Only the total rounds up.'
              : count
                ? 'Ready as soon as you confirm.'
                : 'Max fills your remaining budget.';
    submit.disabled = !plan.ok;
    submit.textContent = plan.ok ? 'Train ' + units(plan.count) : 'Train troops';
  }
  assign.onchange = refresh;
  for (const type of types) {
    const field = input(type);
    field.onfocus = () => field.select();
    field.oninput = refresh;
    field.onblur = () => {
      if (!field.value.trim()) field.value = '0';
    };
    field.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing && !e.repeat) {
        e.preventDefault();
        submit.click();
      }
    };
  }
  for (const button of body.querySelectorAll('[data-unlock]'))
    button.onclick = () => unlock(button.dataset.unlock);
  for (const button of body.querySelectorAll('[data-train]'))
    button.onclick = () => {
      const [action, type] = button.dataset.train.split(':');
      const counts = quantities();
      input(type).value =
        action === 'max'
          ? trainingMax(s, id, type, counts)
          : counts[type] + { minus: -1, plus: 1, five: 5 }[action];
      refresh();
    };
  submit.onclick = () => confirm(id, quantities(), squad());
  refresh();
}
