// A preview only. The campaign validates and commits an assignment on confirmation.
const S = AtlasStrategy;
const count = (n) => n + (n === 1 ? ' unit' : ' units');
function label(s, scope) {
  if (!scope) return 'Available';
  if (scope === 'all') return 'All borders';
  const [kind, id] = scope.split(':');
  return kind === 'near' ? 'Near ' + S.name(s, +id) : 'Facing ' + s.factions[+id].name;
}
export function standingOrders({
  s,
  id,
  selection,
  selected,
  icon,
  flag,
  html,
  show,
  modal,
  dialog,
  btn,
  onChoose,
  onConfirm,
}) {
  const roster = new Map(s.units.map((u) => [u.id, u]));
  const groups = [...s.squads].sort((a, b) => Number(!!b.guard) - Number(!!a.guard));
  const pending = selection.length
    ? { id: s.nextSquad, name: 'Border guard ' + s.nextSquad, ids: selection }
    : null;
  if (pending) groups.unshift(pending);
  const world = pending ? { ...s, squads: groups } : s;
  let current = groups.find((g) => g.id === id) || groups[0];
  const owned = DungeonCampaign.NATIONS.filter((n) => s.owners[n.id] === 0)
    .map((n) => n.id)
    .sort((a, b) => S.name(s, a).localeCompare(S.name(s, b)));
  const borders = S.borders(s, true);
  const contact = new Set(borders.flatMap((r) => r.facing));
  const rivals = s.factions
    .filter((f) => f.id && s.owners.includes(f.id))
    .sort((a, b) => Number(contact.has(b.id)) - Number(contact.has(a.id)) || a.name.localeCompare(b.name));
  const home = owned.includes(selected) ? selected : (borders[0]?.id ?? s.home);
  const rival = rivals.find((f) => s.owners[selected] === f.id) || rivals[0];
  let scope = current?.guard || 'all';
  const option = (key, text) =>
    `<option value="${key}" ${key === scope ? 'selected' : ''}>${html(text)}</option>`;
  const control = (key, text, cls, extra = '') =>
    `<button type="button" data-duty="${key}" class="${cls}" ${extra}>${text}</button>`;

  if (!current) {
    modal(
      'Standing orders',
      `<h3>Choose your border guards</h3>
      <p>In Troops, select the units you want and choose <strong>Guard borders</strong>. They’ll follow the border as it changes. You can review the first moves before they leave.</p>
      ${btn('units', icon('Users') + ' Choose troops', 'primary full')}`,
    );
    return;
  }
  modal(
    'Standing orders',
    `<section class="standing">
    <div class="d-groups"><h3>Guard group</h3>
      <div class="d-squads"></div>
      ${control('choose', icon('Users') + ' Choose troops', 'secondary full')}
      ${btn('command', icon('ArrowLeft') + ' Border command', 'textlink full')}
    </div><div class="d-planner"></div>
  </section>`,
  );
  const root = dialog.querySelector('.standing');
  const el = (css) => root.querySelector(css);
  function render() {
    const g = current;
    const planner = el('.d-planner');
    const fresh = g === pending;
    el('.d-squads').innerHTML = groups
      .map((item) =>
        control(
          'group:' + item.id,
          icon(item.guard ? 'ShieldCheck' : 'Users') +
            `<span><b>${item === pending ? 'New group' : html(item.name)}</b>
      <small>${count(item.ids.length)} · ${html(label(s, item.guard))}</small></span>`,
          'd-squad',
          'aria-pressed="' + (g === item) + '"',
        ),
      )
      .join('');
    const [kind] = scope.split(':');
    const tab = (key, text, disabled = false) =>
      control(key, text, '', 'aria-pressed="' + (kind === key) + '"' + (disabled ? ' disabled' : ''));
    const detail =
      kind === 'near'
        ? `<select aria-label="Country to guard near" data-scope>${owned.map((i) => option('near:' + i, S.name(s, i))).join('')}</select>
          <small>Follow the nearest stretch of border connected to this country.</small>`
        : kind === 'rival'
          ? `<select aria-label="Rival to watch" data-scope>${rivals.map((f) => option('rival:' + f.id, f.name + (contact.has(f.id) ? '' : ' · No active border'))).join('')}</select>
          <small>Follow every border with this empire. A peace agreement puts this group on standby.</small>`
          : `<small>Fill urgent gaps first, then spread out along rival borders. Watch the outer edge while no rivals are nearby.</small>`;
    const plan = S.guardPlan(world, g.id, scope);
    const { rows, moves } = plan;
    const moving = g.ids.filter((i) => roster.get(i).move).length;
    const underGuard = rows.filter((r) => r.planned).length;
    const posts = rows
      .map((r) => {
        const trips = moves.filter((m) => m.to === r.id);
        const arriving = trips.length
          ? ' · ' + trips.length + ' arriving by day ' + (s.day + Math.max(...trips.map((m) => m.days)))
          : r.incoming
            ? ' · ' + r.incoming + ' on the way'
            : '';
        return `<div class="d-post">${flag(r.id)}<b>${show(r.id)}</b>
        ${r.due ? '<small class="gold">Day ' + r.due + '</small>' : ''}
        <small class="${r.planned ? 'aqua' : 'gold'}">${r.planned ? count(r.planned) + arriving : 'Open'}</small></div>`;
      })
      .join('');
    const trips = moves
      .map(
        (m) => `<div><span>${html(S.TROOPS[roster.get(m.id).type].name)} ${m.id}</span>
      <span>${show(m.from)} → ${show(m.to)}</span><small>Day ${s.day + m.days}</small></div>`,
      )
      .join('');
    const opened = borders.filter(
      (row) =>
        row.rivals &&
        row.guards &&
        !row.incoming &&
        moves.filter((m) => m.from === row.id).length === row.guards &&
        !moves.some((m) => m.to === row.id),
    );
    const unchanged = g.guard === scope;
    const empty =
      kind === 'rival'
        ? 'No shared border to guard right now. The group will wait for one.'
        : 'No exposed countries yet. Your home is safe. The group will move when a new border opens.';
    const status = !rows.length
      ? empty
      : moves.length
        ? count(moves.length) + (unchanged ? ' will move on the next game day.' : ' will move now.')
        : underGuard < rows.length
          ? 'No spare member can reach the gaps in time.'
          : 'No moves needed right now.';
    planner.innerHTML = `${fresh ? '<label>Group name<input id="guard-name" maxlength="60" value="' + html(g.name) + '"></label>' : ''}
      <div class="row between"><h3>Which border?</h3>${g.guard ? '<small class="aqua">' + icon('ShieldCheck') + ' On duty</small>' : ''}</div>
      <div class="row d-tabs">${tab('all', 'All borders')}${tab('near', 'Near a country')}${tab('rival', 'Face a rival', !rivals.length)}</div>
      ${detail}
      <div class="d-plan" aria-live="polite">
        ${
          plan.ok
            ? `${
                rows.length
                  ? `<div class="row between"><b>Coverage after moves</b><strong>${underGuard} of ${rows.length}</strong></div>
          <div class="d-posts">${posts}</div>`
                  : ''
              }
          <p>${status} ${moving ? count(moving) + ' already traveling will finish first.' : ''}</p>
          ${opened.length ? '<small class="gold">Leaves ' + opened.map((r) => show(r.id)).join(', ') + ' without a guard.</small>' : ''}
          ${trips ? '<div class="d-routes">' + trips + '</div>' : ''}`
            : `<p class="gold">${html(plan.reason)}</p>`
        }
      </div>
      <div class="d-commit">
        <small>Rechecks daily. Guards only move through your territory and never spend points or start attacks.</small>
        ${unchanged ? '' : control('confirm', icon('ShieldCheck') + (fresh ? 'Save & start guard duty' : g.guard ? 'Change assignment' : 'Start guard duty'), 'primary full', plan.ok ? '' : 'disabled')}
        ${g.guard ? control('stop', 'End guard duty', 'secondary full') : ''}
      </div>`;
  }

  root.addEventListener('input', (e) => {
    if (e.target.id === 'guard-name') pending.name = e.target.value;
  });
  root.addEventListener('change', (e) => {
    if (!e.target.matches('[data-scope]')) return;
    scope = e.target.value;
    render();
    el('[data-scope]').focus({ preventScroll: true });
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-duty]');
    if (!b || b.disabled) return;
    const [action, value] = b.dataset.duty.split(':');
    switch (action) {
      case 'confirm':
        return onConfirm(current.id, scope, current === pending ? pending.name : null);
      case 'stop':
        return onConfirm(current.id, null);
      case 'choose':
        return onChoose(current === pending ? selection : []);
      case 'group':
        current = groups.find((g) => g.id === +value);
        scope = current.guard || 'all';
        break;
      case 'all':
        scope = 'all';
        break;
      case 'near':
      case 'rival':
        scope = current.guard?.startsWith(action + ':')
          ? current.guard
          : action + ':' + (action === 'near' ? home : rival.id);
        break;
    }
    render();
    el('[data-duty="' + b.dataset.duty + '"]')?.focus({ preventScroll: true });
  });
  render();
  el('[aria-pressed="true"]').scrollIntoView({ block: 'nearest' });
}
