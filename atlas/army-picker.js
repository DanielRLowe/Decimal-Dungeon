import { makePool, mixOrder, portionSize, suggestion } from './portions.mjs';
import { miniature } from './headquarters.js';

// The order dialog is a paused snapshot. Build the sorted ID lists only
// when a destination changes, never once per slider pixel.
export function armyPicker({
  root,
  s,
  units,
  rows,
  icon,
  show,
  initialSite,
  initialShare,
  automatic,
  change,
}) {
  const S = AtlasStrategy;
  const types = Object.keys(S.TROOPS);
  const home = root.querySelector('.ord-summary');
  const el = (selector) => home.querySelector(selector);
  const siteOptions = new Map();
  let site = initialSite,
    protect = initialShare?.protect ?? true,
    pool,
    eligible,
    sequence,
    counts,
    filtered,
    byType,
    picked,
    target;
  let percent = initialShare?.percent ?? null;
  home.innerHTML = `
    <div class="ord-source">
      <label for="ord-source">From</label>
      <select id="ord-source" aria-label="Send troops from"></select>
      <button type="button" class="secondary" data-order="details">${icon('List')} Pick units</button>
    </div>
    <div class="ord-portion">
      <div class="ord-row between">
        <b class="ord-send-count" aria-live="polite"></b>
        <span class="ord-remain"></span>
        <button type="button" data-order="clear" class="textlink">Clear</button>
      </div>
      <input type="range" aria-label="Number of units to send" min="0" step="1" id="ord-slider">
      <div class="ord-percent">
        ${[25, 50, 75, 100].map((n) => `<button type="button" class="secondary" data-order="${n === 100 ? 'all' : 'percent:' + n}">${n === 100 ? 'All' : n + '%'}</button>`).join('')}
      </div>
    </div>
    <div class="ord-totals"></div>
    <label class="ord-protect"><input id="ord-protect" type="checkbox" checked><span></span></label>`;
  const slider = el('#ord-slider'),
    source = el('#ord-source'),
    keep = el('#ord-protect');

  const emit = (ids, suggested = false) => {
    picked = new Set(ids);
    update(picked);
    change(picked, suggested);
  };
  function calculate() {
    filtered = pool.scope(site, false);
    eligible = pool.scope(site, protect);
    sequence = mixOrder(eligible);
    byType = Object.fromEntries(types.map((k) => [k, eligible.filter((u) => u.type === k)]));
    const stationed = site == null ? pool.ready : pool.bySite.get(site) || [];
    const protectedCount = filtered.reduce((n, u) => n + Number(pool.protectedIds.has(u.id)), 0);
    keep.checked = protect;
    el('.ord-protect').hidden = !protectedCount;
    el('.ord-protect span').textContent =
      'Keep ' + protectedCount + ' guard' + (protectedCount === 1 ? '' : 's') + ' in place';
    slider.max = eligible.length;
    slider.disabled = !eligible.length;
    const tiny = pool.ready.length <= 5;
    const step = (type, op, label, content) =>
      `<button type="button" class="secondary" data-step="${op}" aria-label="${label} · ${S.TROOPS[type].name}">${content}</button>`;
    el('.ord-totals').innerHTML =
      types
        .map((type) => {
          const allHere = stationed.filter((u) => u.type === type);
          const n = byType[type].length;
          if (!allHere.length) return '';
          const travel = n && target != null ? ' · ' + pool.days(byType[type][0]) + 'd' : '';
          const detail = n
            ? n + ' available' + travel
            : allHere.some((u) => tripAvailable(u))
              ? 'On guard'
              : allHere.every((u) => u.country === target)
                ? 'Already here'
                : 'No route';
          const ids =
            tiny && n <= 3
              ? byType[type]
                  .map(
                    (u) =>
                      `<button type="button" class="ord-id" data-order="unit:${u.id}" title="Select ${S.TROOPS[type].name} ${u.id}">#${u.id}</button>`,
                  )
                  .join('')
              : '';
          return `<div class="ord-kind" data-kind="${type}">
        ${miniature(type)}
        <div class="ord-kind-label"><b>${S.TROOPS[type].name}</b><small>${detail}</small></div>
        <div class="ord-ids">${ids}</div>
        <div class="ord-adjust">
          ${step(type, 'minus', 'Remove one', icon('Minus'))}
          <input type="text" value="0" inputmode="numeric" autocomplete="off" maxlength="9" aria-label="${S.TROOPS[type].name} to send">
          ${step(type, 'plus', 'Add one', icon('Plus'))}
          ${step(type, 'max', 'Select all', 'Max')}
        </div>
      </div>`;
        })
        .join('') || '<p class="ord-empty">No ready troops here. Train more or wait for an arrival.</p>';
    for (const line of home.querySelectorAll('.ord-kind')) {
      const type = line.dataset.kind;
      const input = line.querySelector('input');
      input.onfocus = () => input.select();
      input.disabled = !byType[type].length;
      input.oninput = () => {
        const digits = input.value.replace(/\D/g, '');
        input.value = digits;
        adjust(type, Number(digits));
        if (digits) input.value = counts[type];
      };
      input.onblur = () => (input.value = counts[type]);
      input.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          input.blur();
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          adjust(type, counts[type] + (e.key === 'ArrowUp' ? 1 : -1));
          input.value = counts[type];
        }
      };
      for (const b of line.querySelectorAll('[data-step]'))
        b.onclick = () => {
          adjust(
            type,
            b.dataset.step === 'max'
              ? byType[type].length
              : counts[type] + (b.dataset.step === 'plus' ? 1 : -1),
          );
        };
    }
  }
  function tripAvailable(u) {
    return Number.isFinite(pool.days(u));
  }
  function adjust(type, n) {
    percent = null;
    const group = byType[type];
    const capped = Math.min(group.length, Math.max(0, n));
    const take = group.filter((u) => picked.has(u.id));
    if (take.length < capped)
      take.push(...group.filter((u) => !picked.has(u.id)).slice(0, capped - take.length));
    const other = eligible.filter((u) => u.type !== type && picked.has(u.id));
    emit([...other, ...take.slice(0, capped)].map((u) => u.id));
  }
  function update(ids) {
    picked = ids;
    const list = eligible.filter((u) => ids.has(u.id));
    counts = Object.fromEntries(types.map((k) => [k, 0]));
    for (const u of list) counts[u.type]++;
    const count = list.length;
    slider.value = count;
    slider.style.setProperty('--filled', (100 * count) / Math.max(1, eligible.length) + '%');
    slider.setAttribute('aria-valuetext', count + ' of ' + eligible.length + ' available');
    el('.ord-send-count').textContent = count + ' of ' + eligible.length + ' selected';
    const stationed = site == null ? pool.ready : pool.bySite.get(site) || [];
    const elsewhere = ids.size - count;
    const held = stationed.length - filtered.length;
    el('.ord-remain').textContent =
      eligible.length -
      count +
      ' spare' +
      (elsewhere ? ' · ' + elsewhere + ' can’t move' : held ? ' · ' + held + ' stay home' : '');
    // Clear is also how a player opts out of automatic suggestions before choosing a target.
    for (const button of home.querySelectorAll('.ord-percent button')) {
      button.disabled = !eligible.length;
      const amount = button.dataset.order === 'all' ? 100 : Number(button.dataset.order.split(':')[1]);
      const n = portionSize(eligible.length, amount);
      button.title = 'Select ' + n + ' of ' + eligible.length + ' available';
      button.setAttribute('aria-pressed', String(percent === amount && count === n && n > 0));
    }
    for (const line of home.querySelectorAll('.ord-kind')) {
      const type = line.dataset.kind;
      const n = counts[type],
        max = byType[type].length;
      const field = line.querySelector('input');
      if (field !== document.activeElement) field.value = n;
      line.classList.toggle('included', n > 0);
      line.querySelector('[data-step=minus]').disabled = !n;
      line.querySelector('[data-step=plus]').disabled = n >= max;
      line.querySelector('[data-step=max]').disabled = n >= max;
      for (const b of line.querySelectorAll('.ord-id'))
        b.setAttribute('aria-pressed', String(ids.has(Number(b.dataset.order.split(':')[1]))));
    }
  }
  function prepare(to, trip, duty) {
    target = to;
    const opponent =
      to == null ? null : s.owners[to] === 0 ? rows.find((row) => row.id === to)?.opponent : to;
    pool = makePool(units, rows, duty, trip, opponent == null ? null : S.matchup(s, opponent).counter);
    siteOptions.clear();
    for (const unit of pool.candidates) {
      if (!siteOptions.has(unit.country)) siteOptions.set(unit.country, { n: 0, days: pool.days(unit) });
      siteOptions.get(unit.country).n++;
    }
    // A source picked on the map stays locked even if the destination
    // excludes every unit there. Never silently widen to the whole empire.
    if (site != null && !siteOptions.has(site)) siteOptions.set(site, { n: 0, days: Infinity });
    const sites = [...siteOptions].sort(
      ([a, l], [b, r]) => l.days - r.days || S.name(s, a).localeCompare(S.name(s, b)),
    );
    source.innerHTML =
      '<option value="">All countries · ' +
      pool.candidates.length +
      '</option>' +
      sites
        .map(
          ([id, rec]) =>
            `<option value="${id}">${show(id)} · ${rec.n}${target != null && rec.n ? ' · ' + rec.days + 'd' : ''}</option>`,
        )
        .join('');
    source.value = site ?? '';
    source.disabled = !sites.length;
    calculate();
  }
  function reflect(ids) {
    // Manual groups can deliberately include assigned guards or troops that
    // cannot travel. Make those exceptions visible; never add them silently.
    const offsite = site != null && pool.ready.some((u) => ids.has(u.id) && u.country !== site);
    const guards = protect && pool.ready.some((u) => ids.has(u.id) && pool.protectedIds.has(u.id));
    if (offsite) {
      site = null;
      source.value = '';
    }
    if (guards) {
      protect = false;
    }
    if (offsite || guards) calculate();
    update(ids);
  }
  function fraction(n) {
    percent = n;
    return new Set(sequence.slice(0, portionSize(eligible.length, n)));
  }
  function auto() {
    percent = null;
    return new Set(suggestion(s, target, pool, S, site));
  }
  slider.oninput = () => {
    percent = null;
    emit(sequence.slice(0, Number(slider.value)));
  };
  source.onchange = () => {
    site = source.value === '' ? null : Number(source.value);
    calculate();
    // Switching bases should never change a suggested party of one into a
    // country's entire army. Carry over percentages or the exact type mix.
    if (percent != null) emit(fraction(percent));
    else if (target != null && automatic()) emit(auto(), true);
    else if (target == null && automatic()) emit(fraction(100));
    else emit(types.flatMap((type) => byType[type].slice(0, counts[type]).map((u) => u.id)));
  };
  keep.onchange = () => {
    protect = keep.checked;
    calculate();
    // Unchecking the box expands the pool but does not add guards until
    // the player explicitly changes the requested number.
    percent = null;
    emit(eligible.filter((u) => picked.has(u.id)).map((u) => u.id));
  };
  return {
    prepare,
    reflect,
    fraction,
    auto,
    get available() {
      return eligible;
    },
    nearest: () => pool.scope(site, true)[0],
    reset: () => {
      percent = null;
    },
    get percent() {
      return percent;
    },
    get mapSelection() {
      return percent && picked.size === portionSize(sequence.length, percent)
        ? { percent, basis: sequence.slice(), site, protect }
        : null;
    },
  };
}
