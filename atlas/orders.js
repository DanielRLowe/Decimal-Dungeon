import { destinationBook } from './destinations.js';
import { armyPicker } from './army-picker.js';
import { agreementBlock, borders, deployment, surrenderNote, battleNote } from './deployment.js';
import { clean } from './places.js';

// The game pauses while this dialog is open. Only a confirmed dispatch or an
// explicit move to the map hands control of this selection to the campaign.
export function openOrders({
  s,
  initial = null,
  initialTarget = null,
  initialSite = null,
  initialShare = null,
  selected,
  icon,
  flag,
  piece,
  html,
  show,
  modal,
  dialog,
  save,
  onPreview,
  onChoose,
  onDispatch,
  onPact,
  onDefense,
  onGuard,
  onTrain,
}) {
  const S = AtlasStrategy;
  const ready = new Set(S.readyUnits(s));
  let duty = S.guardDuty(s);
  const units = s.units.filter((u) => u.owner === 0 && !u.transit);
  const attacks = new Map();
  for (const a of s.attacks) for (const id of a.ids) attacks.set(id, a);
  const countries = new Map();
  const byId = new Map();
  for (const u of units) {
    byId.set(u.id, u);
    if (!countries.has(u.country)) countries.set(u.country, []);
    countries.get(u.country).push(u);
  }
  const countryOrder = (a, b) => S.name(s, a).localeCompare(S.name(s, b));
  const locations = [...countries.keys()].sort(
    (a, b) => Number(b === selected) - Number(a === selected) || countryOrder(a, b),
  );
  const index = DungeonCampaign.NATIONS.map((n) => ({
    id: n.id,
    terms: [S.name(s, n.id), n.name, n.code, S.capital(s, n.id).name].map(clean),
  }));
  const exposed = borders(s);
  const frontier = S.frontier(s).sort(countryOrder);
  const pickReady = (ids) => new Set(ids.filter((id) => ready.has(id)));
  let explicit = initial != null;
  let editing = null;
  let target = initialTarget;
  let trip = target == null ? null : deployment(s, target);
  let picked = pickReady(initial ?? []);
  let individual = false;
  let openCountry = null;
  let page = 0;
  let shown = new Map();
  let matches = [];
  let cursor = 0;
  const button = (act, label, cls = '', disabled = false, title = '') =>
    '<button type="button" data-order="' +
    act +
    '" class="' +
    cls +
    '"' +
    (disabled ? ' disabled' : '') +
    (title ? ' title="' + html(title) + '" aria-label="' + html(title) + '"' : '') +
    '>' +
    label +
    '</button>';
  const field = (id, placeholder) =>
    '<label class="ord-field">' +
    icon('Search') +
    '<input type="search" autocomplete="off" spellcheck="false" id="' +
    id +
    '" placeholder="' +
    placeholder +
    '" aria-label="' +
    placeholder +
    '"></label>';
  modal(
    'Troop command',
    `
    <section class="orders">
      <div class="ord-roster">
        <div class="ord-row ord-heading">
          <h3>Send troops <small>${ready.size} of ${units.length} ready</small></h3>
          ${button('train', icon('Plus') + 'Train', 'secondary')}
        </div>
        <section class="ord-summary"></section>
        <section class="ord-manual" hidden>
        <div class="ord-filters">
          ${field('ord-filter', 'Unit or country')}
          <select id="ord-type" aria-label="Unit type">
            <option value="">All types</option>
            ${Object.entries(S.TROOPS)
              .map(([id, t]) => '<option value="' + id + '">' + html(t.name) + '</option>')
              .join('')}
          </select>
          <select id="ord-status" aria-label="Unit status">
            <option value="">All units</option>
            <option value="ready">Ready</option>
            <option value="moving">Moving</option>
            <option value="guard">On guard duty</option>
            <option value="picked">Selected</option>
          </select>
        </div>
        <div class="ord-tools ord-row"></div>
        <div class="ord-list" aria-label="Troops"></div>
        </section>
        <div class="ord-saved"></div>
        <div class="ord-note" role="status"></div>
      </div>
      <div class="ord-destination">
        <div class="ord-row ord-heading">
          <h3>Destination</h3>
          ${button('defense', icon('Shield') + 'Cover borders', 'secondary')}
        </div>
        ${field('ord-destination', 'Search for a country or capital')}
        <div class="ord-choices"></div>
        <div class="ord-review" aria-live="polite"></div>
      </div>
    </section>`,
  );
  const root = dialog.querySelector('.orders');
  root.style.setProperty('--ord-color', s.factions[0].color);
  const el = (selector) => root.querySelector(selector);
  const finder = el('#ord-destination');
  const choices = el('.ord-choices');
  const review = el('.ord-review');
  const list = el('.ord-list');
  const statusFilter = el('#ord-status');
  const typeFilter = el('#ord-type');
  const locationFilter = el('#ord-filter');
  const picker = armyPicker({
    root,
    s,
    units,
    rows: exposed,
    icon,
    show,
    initialSite,
    initialShare,
    automatic: () => !explicit,
    change(ids, suggested = false) {
      picked = ids;
      explicit = !suggested;
      refreshSaved();
      renderDestination();
    },
  });
  picker.prepare(target, trip, duty);
  if (!explicit)
    picked = target != null ? picker.auto() : initialSite != null ? picker.fraction(100) : new Set();
  function groupList() {
    if (!s.squads.length)
      return '<small class="ord-info">Save a selection as a group to choose it again later.</small>';
    return (
      '<div class="ord-groups">' +
      s.squads
        .map((group) => {
          const members = [...pickReady(group.ids)];
          const count = members.length;
          const included = count > 0 && members.every((id) => picked.has(id));
          return (
            '<div class="ord-group' +
            (included ? ' included' : '') +
            '">' +
            button(
              'group:' + group.id,
              icon('Users') +
                '<span>' +
                html(group.name) +
                '</span><small>' +
                count +
                '/' +
                group.ids.length +
                ' ready</small>',
              '',
              !count,
              'Select ' + group.name,
            ) +
            button(
              'combine:' + group.id,
              icon(included ? 'Minus' : 'Plus'),
              '',
              !count,
              included ? 'Deselect members of ' + group.name : 'Add ' + group.name + ' to selection',
            ) +
            button(
              'guard:' + group.id,
              icon(group.guard ? 'ShieldCheck' : 'Shield') + (group.guard ? 'Guarding' : 'Guard'),
              group.guard ? 'ord-guarding' : '',
              false,
              (group.guard ? 'Manage guard duty for ' : 'Assign guard duty to ') + group.name,
            ) +
            button('edit:' + group.id, icon('Pencil'), '', false, 'Edit ' + group.name) +
            '</div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  function editForm() {
    const updating = editing.id != null;
    const locked = editing.unavailable.length;
    if (editing.removing)
      return (
        '<div class="ord-edit"><div>Remove <b>' +
        html(editing.original) +
        '</b>? All its units will stay on the map.</div>' +
        '<div class="ord-row">' +
        button('keep', 'Keep group', 'secondary') +
        button('confirmRemove', 'Remove group', 'secondary danger') +
        '</div></div>'
      );
    return (
      '<div class="ord-edit">' +
      '<label for="ord-name">Group name</label><div class="ord-row"><input id="ord-name" maxlength="60" autocomplete="off" placeholder="Border guard" value="' +
      html(editing.name) +
      '">' +
      button('commit', updating ? 'Update' : 'Save', 'primary', !picked.size && !locked) +
      button('cancel', 'Cancel', 'secondary') +
      '</div>' +
      '<div class="ord-row"><small>Choose members above.' +
      (locked ? ' ' + locked + ' on the move will stay in the group.' : '') +
      '</small>' +
      (updating ? button('remove', 'Remove group', 'textlink danger') : '') +
      '</div></div>'
    );
  }

  const duration = (days) => days + (days === 1 ? ' day' : ' days');
  const label = (u) => S.TROOPS[u.type].name + ' ' + u.id;
  function countryRows([id, members]) {
    const alert = s.warnings.find((w) => w.target === id);
    const ids = shown
      .get(id)
      .filter((u) => ready.has(u.id))
      .map((u) => u.id);
    const all = ids.length && ids.every((i) => picked.has(i));
    const heading =
      '<div class="ord-place ord-row">' +
      flag(id) +
      '<b>' +
      show(id) +
      '</b>' +
      (alert ? '<small class="gold">' + icon('TriangleAlert') + ' Day ' + alert.due + '</small>' : '') +
      button('country:' + id, all ? 'Clear here' : 'Select here', 'textlink', !ids.length) +
      '</div>';
    return (
      heading +
      members
        .map((u) => {
          const a = attacks.get(u.id),
            available = ready.has(u.id),
            chosen = picked.has(u.id);
          const destination = u.route?.at(-1) ?? u.move?.to;
          const option = trip?.options.get(u.id);
          let status;
          if (a) status = 'Attacking ' + show(a.to) + ' · Day ' + a.due;
          else if (u.move)
            status = 'Moving to ' + show(destination) + (u.route?.length ? '' : ' · Day ' + u.move.end);
          else if (!available) status = 'On assignment';
          else if (target === u.country) status = 'Already here';
          else if (option) status = (trip.guards.has(u.id) ? 'Guard · ' : '') + duration(option.days);
          else if (trip) status = 'No route';
          else if (alert) status = 'Guarding · Day ' + alert.due;
          else if (duty.has(u.id)) status = 'Guard duty · ' + html(duty.get(u.id).name);
          else status = 'Ready';
          return (
            '<button type="button" class="ord-unit" data-order="unit:' +
            u.id +
            '" aria-pressed="' +
            chosen +
            '"' +
            (available ? '' : ' disabled') +
            '><span class="ord-check">' +
            (chosen ? icon('Check') : '') +
            '</span>' +
            piece(u.type) +
            '<b>' +
            html(label(u)) +
            '</b><small class="' +
            (available ? (alert ? 'gold' : 'aqua') : '') +
            '">' +
            status +
            '</small></button>'
          );
        })
        .join('')
    );
  }

  function roster(reset = false) {
    el('.ord-manual').hidden = !individual;
    el('.ord-summary').hidden = individual;
    if (!individual) {
      picker.reflect(picked);
      list.replaceChildren();
      return;
    }
    if (reset) {
      openCountry = null;
      page = 0;
    }
    const top = reset ? 0 : list.scrollTop;
    const q = clean(locationFilter.value),
      type = typeFilter.value,
      status = statusFilter.value;
    shown = new Map();
    for (const id of locations) {
      const rows = countries.get(id).filter((u) => {
        if (type && u.type !== type) return false;
        if (status === 'picked' && !picked.has(u.id)) return false;
        if (status === 'ready' && !ready.has(u.id)) return false;
        if (status === 'moving' && !u.move) return false;
        if (status === 'guard' && !duty.has(u.id)) return false;
        if (!q) return true;
        const to = u.route?.at(-1) ?? u.move?.to;
        return (
          index[id].terms.some((t) => t.includes(q)) ||
          clean(label(u)).includes(q) ||
          (to != null && index[to].terms.some((t) => t.includes(q)))
        );
      });
      if (rows.length) shown.set(id, rows);
    }
    const filtered = q || type || status;
    const count = filtered ? shownIds().length : ready.size;
    el('.ord-tools').innerHTML =
      button('totals', icon('ArrowLeft') + 'Totals', 'secondary') +
      '<b aria-live="polite">' +
      picked.size +
      ' selected</b>' +
      button('allVisible', filtered ? 'All shown · ' + count : 'All ready · ' + count, 'secondary', !count) +
      button('clearVisible', 'Clear', 'textlink', !picked.size);
    // Never create a screenful of nodes for a 500-member unit type. Keep
    // every country one tap away and paginate a single country's IDs.
    const rank = new Map([...(trip?.options.keys() ?? [])].map((id, i) => [id, i]));
    const sorted = [...shown].map(([id, members]) => {
      if (trip) members.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
      return [id, members];
    });
    if (trip) sorted.sort((a, b) => (rank.get(a[1][0].id) ?? Infinity) - (rank.get(b[1][0].id) ?? Infinity));
    const perPage = 24;
    if (openCountry != null && !shown.has(openCountry)) openCountry = null;
    if (openCountry != null) {
      const members = shown.get(openCountry);
      page = Math.min(page, Math.floor((members.length - 1) / perPage));
      const bar =
        '<div class="ord-row ord-pages">' +
        button('backSites', icon('ArrowLeft') + ' Countries', 'textlink') +
        (members.length > perPage
          ? button('prevPage', icon('ArrowLeft'), 'secondary', !page, 'Previous units') +
            '<small>' +
            (page + 1) +
            ' / ' +
            Math.ceil(members.length / perPage) +
            '</small>' +
            button(
              'nextPage',
              icon('ArrowRight'),
              'secondary',
              (page + 1) * perPage >= members.length,
              'Next units',
            )
          : '') +
        '</div>';
      list.innerHTML = bar + countryRows([openCountry, members.slice(page * perPage, (page + 1) * perPage)]);
    } else
      list.innerHTML =
        sorted
          .map(([id, members]) => {
            const count = members.filter((u) => picked.has(u.id)).length;
            const types = Object.keys(S.TROOPS)
              .map((k) => {
                const n = members.filter((u) => u.type === k).length;
                return n ? piece(k) + '<b>' + n + '</b>' : '';
              })
              .join('');
            return button(
              'openSite:' + id,
              flag(id) +
                '<b>' +
                show(id) +
                '</b><span>' +
                types +
                '</span><small>' +
                count +
                '/' +
                members.length +
                '</small>' +
                icon('ChevronRight'),
              'ord-site',
            );
          })
          .join('') ||
        (units.length
          ? '<p>No matching units. ' + button('reset', 'Clear filters', 'textlink') + '</p>'
          : '<p>Train a unit to begin.</p>');
    list.scrollTop = top;
  }
  function shownIds() {
    return [...shown.values()]
      .flat()
      .filter((u) => ready.has(u.id))
      .map((u) => u.id);
  }

  function resetFilters() {
    statusFilter.value = typeFilter.value = locationFilter.value = '';
  }

  function countryButton(id, note) {
    return button(
      'destination:' + id,
      flag(id) + '<b>' + show(id) + '</b><small>' + note + '</small>',
      'ord-result',
    );
  }

  const book = destinationBook({ s, frontier, exposed, countryOrder, icon, flag, show, html, button });
  book.select(target);
  function searchCountries(q) {
    // A current name or original country name wins over a partial match in a
    // capital. Search never sends an order, even when Enter selects a result.
    const score = (n) => (n.terms.includes(q) ? 0 : n.terms.some((t) => t.startsWith(q)) ? 1 : 2);
    matches = index
      .filter((n) => n.terms.some((t) => t.includes(q)))
      .sort((a, b) => score(a) - score(b) || countryOrder(a.id, b.id))
      .slice(0, 40);
    cursor = 0;
    choices.innerHTML =
      matches
        .map(({ id }) =>
          countryButton(
            id,
            s.owners[id] === 0
              ? s.countries[id].rebels
                ? 'Reconquer'
                : 'Your territory'
              : frontier.includes(id)
                ? 'Attack'
                : S.relation(s, id)
                  ? 'Agreement'
                  : 'Check route',
          ),
        )
        .join('') || '<p>No matching countries.</p>';
    if (matches.length) choices.firstElementChild.classList.add('active');
    choices.scrollTop = 0;
  }

  function destination(plan) {
    const defense = s.owners[target] === 0;
    const owner = s.factions[s.owners[target]];
    const challenge = s.warnings.find((w) => w.target === target);
    const note = s.countries[target].rebels
      ? s.countries[target].rebels + ' rebels · Send at least as many troops'
      : defense
        ? challenge
          ? 'Defend by day ' + challenge.due
          : 'Your territory'
        : owner
          ? html(owner.name)
          : 'Independent nation';
    const spare = trip.options.get(picker.nearest()?.id);
    return (
      '<div class="ord-target ord-row">' +
      flag(target) +
      '<div><b>' +
      show(target) +
      '</b><small>' +
      note +
      '</small></div>' +
      book.arrows(target) +
      button('untarget', icon('X'), 'square', false, 'Clear destination') +
      '</div>' +
      '<div class="ord-brief" aria-hidden="true"></div>' +
      (spare
        ? '<div class="ord-row ord-nearest">' +
          button('suggest', icon('LocateFixed') + 'Nearest spare · ' + duration(spare.days), 'secondary') +
          button('smart', icon('Sparkles') + 'Suggest team', 'secondary') +
          '</div>'
        : '') +
      '<small class="ord-origin" hidden></small>' +
      (S.relation(s, target)
        ? '<p class="ord-hint">' + html(agreementBlock(s, target)) + '</p>'
        : trip.reason && !plan?.ok
          ? '<p class="ord-hint">' + html(trip.reason) + '</p>'
          : '')
    );
  }

  function orderSummary(plan) {
    if (editing) return '<small>Finish editing the group to give orders.</small>';
    if (clean(finder.value)) return matches.length ? '<small>Choose a result or press Enter.</small>' : '';
    const ids = [...picked];

    if (target != null && S.relation(s, target))
      return button('reviewPact', icon('Handshake') + ' Review agreement', 'primary full', !!editing);
    const warning = S.exposedBorder(s, plan ? plan.units : ids);
    let summary = '';
    if (target != null) {
      if (plan?.ok) {
        const savings = [];
        const due = s.warnings.find((w) => w.target === target)?.due;
        const late = due && plan.units.every((id) => s.day + trip.options.get(id).days > due);
        if (plan.discount) savings.push('Unit match −' + plan.discount);
        if (plan.enclosureDiscount) savings.push('Surrounded −' + plan.enclosureDiscount);
        summary =
          '<div class="ord-row between"><b>' +
          plan.units.length +
          ' moving · Arrive by day ' +
          (s.day + plan.days) +
          '</b>' +
          '<b class="aqua">' +
          (plan.attack ? plan.cost + ' influence' : 'Free') +
          '</b></div>' +
          (plan.rebels
            ? '<small class="gold">' +
              (plan.enough
                ? 'Battle on arrival · Up to ' + plan.risk + ' losses'
                : 'Send ' + plan.needed + ' more to defeat the rebels.') +
              '</small>'
            : '') +
          (savings.length ? '<small>' + savings.join(' · ') + '</small>' : '') +
          (late
            ? '<small class="danger">These units will arrive after the challenge on day ' + due + '.</small>'
            : '') +
          (plan.surrender ? '<small class="gold">' + surrenderNote(plan.surrender) + '</small>' : '') +
          (battleNote(plan.battle)
            ? '<small class="' +
              (plan.battle?.repel ? 'danger' : plan.losses ? 'gold' : 'aqua') +
              '">' +
              battleNote(plan.battle) +
              '</small>'
            : '') +
          (plan.skipped.length ? '<small>' + plan.skipped.length + ' will stay behind.</small>' : '') +
          (!plan.affordable
            ? '<small class="gold">Need ' + plan.shortfall + ' more influence. Review on map to wait.</small>'
            : '');
      } else if (trip.options.size) {
        summary = '<small class="gold">' + (plan ? html(plan.reason) : 'Select units to send.') + '</small>';
      }
    }
    if (warning != null)
      summary +=
        '<small class="gold">This leaves ' + show(warning) + ' undefended during a challenge.</small>';
    if (plan?.units.some((id) => duty.has(id)))
      summary += '<small class="gold">Assigned units resume guard duty after this trip.</small>';
    const clear = !ids.length || (plan && !plan.ok);
    const mapButton = button(
      'choose',
      icon('Map') + (target == null ? 'Choose on map' : 'Review on map'),
      target == null ? 'primary full' : 'textlink full',
      clear,
    );
    if (target == null) return summary + mapButton;
    return (
      summary +
      button(
        'dispatch',
        icon(s.owners[target] === 0 ? 'Shield' : 'Flag') +
          (s.countries[target].rebels
            ? plan?.enough
              ? 'Reconquer '
              : 'Reinforce '
            : s.owners[target] === 0
              ? 'Defend '
              : 'Attack ') +
          show(target),
        'primary full',
        !plan?.ok || !plan.affordable,
      ) +
      mapButton
    );
  }

  let previousCard;
  let destinations, lastAvailable;
  function renderDestination() {
    const q = clean(finder.value);
    const plan =
      !q && target != null && picked.size ? S.previewOrder(s, [...picked], target, trip.paths) : null;
    if (q) {
      previousCard = null;
      searchCountries(q);
    } else {
      matches = [];
      // Keep the live scene mounted while adjusting the mix. Replacing the
      // entire card on every trackpad event loses focus and flashes the canvas.
      if (target == null && lastAvailable !== picker.available) {
        lastAvailable = picker.available;
        destinations = book.menu(lastAvailable);
      }
      const card = target == null ? destinations : destination(plan);
      if (previousCard !== card) {
        const top = choices.scrollTop;
        choices.innerHTML = card;
        previousCard = card;
        choices.scrollTop = top;
      }
      if (target != null) {
        const label = el('.ord-origin');
        const origins = new Set((plan?.units || []).map((id) => byId.get(id).country));
        label.hidden = !origins.size;
        label.textContent = origins.size
          ? 'From ' +
            [...origins]
              .slice(0, 3)
              .map((id) => S.name(s, id))
              .join(', ') +
            (origins.size > 3 ? ' +' + (origins.size - 3) + ' more' : '')
          : '';
        onPreview?.(el('.ord-brief'), target, plan);
      }
    }
    review.innerHTML = orderSummary(plan);
  }
  function selectTarget(id, focus = 'suggest') {
    book.select(id);
    target = id;
    trip = id == null ? null : deployment(s, id);
    picker.prepare(target, trip, duty);
    if (picker.percent != null) picked = picker.fraction(picker.percent);
    else if (!explicit) picked = target == null ? new Set() : picker.auto();
    list.scrollTop = 0;
    finder.value = '';
    choices.scrollTop = 0;
    render('', id == null ? '' : focus);
    if (id == null) finder.focus();
  }

  function refreshSaved() {
    const groupTop = el('.ord-groups')?.scrollTop || 0;
    el('.ord-saved').innerHTML = editing
      ? editForm()
      : '<div class="ord-row ord-heading"><b>Saved groups</b>' +
        button('patrol', icon('ShieldCheck') + 'Guard borders', 'secondary') +
        button('save', icon('Save') + 'Save group', 'secondary', !picked.size) +
        '</div>' +
        groupList();
    if (el('.ord-groups')) el('.ord-groups').scrollTop = groupTop;
  }
  function render(message = '', focus = '') {
    refreshSaved();
    el('.ord-note').innerHTML = message;
    el('[data-order="train"]').disabled = !!editing;
    el('[data-order="defense"]').disabled = !!editing;
    roster();
    renderDestination();
    if (focus === 'name') el('#ord-name')?.focus();
    else if (focus) el('[data-order="' + focus + '"]')?.focus({ preventScroll: true });
  }
  function toggle(ids) {
    const clear = ids.every((id) => picked.has(id));
    for (const id of ids) if (ready.has(id)) clear ? picked.delete(id) : picked.add(id);
  }
  function edit(group) {
    picker.reset();
    editing = {
      id: group?.id,
      original: group?.name,
      name: group?.name || '',
      before: new Set(picked),
      unavailable: group?.ids.filter((id) => !ready.has(id)) || [],
    };
    if (group) picked = pickReady(group.ids);
    render('', 'name');
  }
  function commit() {
    const result = S.saveSquad(s, editing.name, [...picked, ...editing.unavailable], editing.id);
    if (!result.ok) {
      render(html(result.reason), 'name');
      return;
    }
    editing = null;
    explicit = true;
    refreshGroups();
    render('Group saved. Choose Guard to follow a border automatically.');
  }
  function refreshGroups() {
    duty = S.guardDuty(s);
    if (target != null) trip = deployment(s, target);
    picker.prepare(target, trip, duty);
    save();
  }

  root.addEventListener('input', (e) => {
    if (e.target.id === 'ord-name') editing.name = e.target.value;
    else if (e.target === locationFilter) roster(true);
    else if (e.target === finder) renderDestination();
  });
  root.addEventListener('change', (e) => {
    if (e.target === typeFilter || e.target === statusFilter) roster(true);
  });
  root.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.target === finder && finder.value) {
      if (e.key === 'Escape') {
        e.preventDefault();
        finder.value = '';
        renderDestination();
      } else if (e.key === 'Enter' && matches.length) {
        e.preventDefault();
        selectTarget(matches[cursor].id);
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && matches.length) {
        e.preventDefault();
        choices.children[cursor].classList.remove('active');
        cursor = Math.max(0, Math.min(matches.length - 1, cursor + (e.key === 'ArrowDown' ? 1 : -1)));
        const active = choices.children[cursor];
        active.classList.add('active');
        active.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (e.key === 'Escape' && editing) {
      e.preventDefault();
      picked = editing.before;
      editing = null;
      render();
    }
    if (e.key === 'Enter' && e.target.id === 'ord-name') {
      e.preventDefault();
      commit();
    }
  });
  root.addEventListener('click', (e) => {
    const control = e.target.closest('[data-order]');
    if (!control || control.disabled) return;
    e.stopPropagation();
    const [action, num] = control.dataset.order.split(':'),
      id = Number(num);
    if (
      [
        'all',
        'percent',
        'clear',
        'allVisible',
        'clearVisible',
        'unit',
        'country',
        'group',
        'combine',
        'commit',
        'suggest',
        'smart',
      ].includes(action)
    ) {
      explicit = true;
      picker.reset();
    }
    switch (action) {
      case 'train':
        onTrain();
        return;
      case 'reviewPact':
        onPact(target, [...picked]);
        return;
      case 'defense':
        onDefense();
        return;
      case 'guard':
        onGuard(id);
        return;
      case 'patrol': {
        const match = s.squads.find(
          (g) => g.ids.length === picked.size && g.ids.every((id) => picked.has(id)),
        );
        onGuard(match?.id, match ? [] : [...picked]);
        return;
      }
      case 'choose':
        if (picked.size) onChoose([...picked], target, picker.mapSelection);
        return;
      case 'dispatch':
        if (picked.size && target != null) onDispatch([...picked], target);
        return;
      case 'list':
      case 'page':
        if (action === 'page') book.flip(id);
        else book.change(id);
        destinations = book.menu(picker.available);
        choices.scrollTop = 0;
        renderDestination();
        el('[data-order="' + control.dataset.order + '"]')?.focus({ preventScroll: true });
        return;
      case 'swap':
        selectTarget(book.swap(target, id), control.dataset.order);
        return;
      case 'destination':
        selectTarget(id);
        return;
      case 'untarget':
        selectTarget(null);
        return;
      case 'suggest':
        picked = pickReady([picker.nearest()?.id]);
        resetFilters();
        list.scrollTop = 0;
        break;
      case 'reset':
        resetFilters();
        break;
      case 'openSite':
        openCountry = id;
        page = 0;
        list.scrollTop = 0;
        break;
      case 'prevPage':
      case 'nextPage':
        page += action === 'prevPage' ? -1 : 1;
        list.scrollTop = 0;
        break;
      case 'backSites':
        openCountry = null;
        list.scrollTop = 0;
        break;
      case 'totals':
      case 'details':
        individual = action === 'details';
        resetFilters();
        openCountry = null;
        list.scrollTop = 0;
        break;
      case 'smart':
        picked = picker.auto();
        explicit = false;
        break;
      case 'all':
      case 'percent':
        picked = picker.fraction(action === 'all' ? 100 : id);
        break;
      case 'allVisible':
        for (const i of shownIds()) picked.add(i);
        break;
      case 'clearVisible':
      case 'clear':
        picked.clear();
        break;
      case 'unit':
        toggle([id]);
        break;
      case 'country':
        toggle(
          shown
            .get(id)
            .map((u) => u.id)
            .filter((i) => ready.has(i)),
        );
        break;
      case 'group':
        resetFilters();
        picked = pickReady(s.squads.find((g) => g.id === id).ids);
        break;
      case 'combine':
        toggle([...pickReady(s.squads.find((g) => g.id === id).ids)]);
        break;
      case 'edit':
        resetFilters();
        edit(s.squads.find((g) => g.id === id));
        return;
      case 'save':
        edit();
        return;
      case 'cancel':
        picked = editing.before;
        editing = null;
        break;
      case 'commit':
        commit();
        return;
      case 'remove':
        editing.removing = true;
        break;
      case 'keep':
        editing.removing = false;
        break;
      case 'confirmRemove': {
        const result = S.removeSquad(s, editing.id);
        if (!result.ok) {
          render(html(result.reason));
          return;
        }
        picked = editing.before;
        editing = null;
        refreshGroups();
        render('Group removed. Your units are still available.');
        return;
      }
    }
    render('', control.dataset.order);
  });
  render();
  if (target == null && window.innerWidth > 750) finder.focus({ preventScroll: true });
}
