// Campaign dashboards share the same icon, button, and escaping helpers as
// the main map. All actions still go through the application's dispatcher.
const S = AtlasStrategy;

export function goalCabinet({ s, icon, btn, html, medal, progressBar }) {
  const emblems = [
    'Flag',
    'Building2',
    'ShieldPlus',
    'Handshake',
    'Crown',
    'Landmark',
    'Globe2',
    'Compass',
    'Medal',
    'Earth',
  ];
  const goals = S.goals(s);
  const total = goals.length,
    complete = goals.filter((g) => g.done).length;
  const cards = goals.map((g, i) => ({ g, i })).sort((a, b) => Number(a.g.done) - Number(b.g.done));
  const task = (g, i) => {
    if (g.done) return ['standings', 'View standings'];
    if (i === 1 || i === 5) return ['facilities:' + s.home, 'Build at home'];
    if (i === 2) return ['train:' + s.home, 'Train at home'];
    if (i === 3) return ['partners', 'Find a partner'];
    return S.frontier(s).length ? ['front', 'Explore the frontier'] : ['standings', 'View standings'];
  };
  const tile = ({ g, i }) => {
    const [act, label] = task(g, i);
    return btn(
      act,
      '<span class="seal-goal">' +
        icon(emblems[i]) +
        '</span>' +
        '<span class="goal-text"><b>' +
        html(g.name) +
        '</b><small>' +
        html(g.description) +
        '</small>' +
        progressBar(g.current, g.target) +
        '</span>' +
        '<span class="goal-stats"><b>' +
        (g.done ? icon('Check') + ' Earned' : g.current + ' / ' + g.target) +
        '</b>' +
        '<span class="goal-pay">' +
        medal(10) +
        '+' +
        g.points +
        ' ' +
        medal(11) +
        '+' +
        g.influence +
        '</span></span>',
      'goal-tile' + (g.done ? ' earned' : ''),
      g.name + ' · ' + g.description + ' · ' + g.points + ' points, ' + g.influence + ' influence · ' + label,
    );
  };
  return (
    '<section class="desk goal-desk">' +
    '<div class="goal-top"><b>' +
    complete +
    ' / ' +
    total +
    ' earned</b><small>Rewards arrive automatically.</small>' +
    btn(
      'great',
      icon(S.empire(s).reserves ? 'Star' : 'LockKeyhole') +
        ' Great Projects' +
        (S.empire(s).reserves ? '' : ' · 5 countries'),
      S.empire(s).reserves ? 'primary' : 'secondary',
    ) +
    btn('standings', icon('Trophy') + ' Standings', 'secondary') +
    '</div>' +
    '<div class="goal-rack">' +
    cards.map(tile).join('') +
    '</div>' +
    btn(
      'citizens',
      icon('Users') +
        ' Happy world · ' +
        (s.civic.best >= S.citizens.STREAK
          ? 'Medal earned!'
          : 'Keep everyone happy for ' + S.citizens.STREAK + ' days') +
        icon('ChevronRight'),
      'textlink full happy-medal',
    ) +
    '</section>'
  );
}

export function rankings({ s, icon, btn, html, flag, group, difficulty }) {
  const positions = s.factions
    .map((f) => ({ ...f, total: S.total(s, f.id), units: 0 }))
    .sort((a, b) => b.total - a.total);
  const sizes = Array(positions.length).fill(0);
  for (const u of s.units) if (!u.transit) sizes[u.owner]++;
  const row = (f, i) => {
    const id = s.owners.indexOf(f.id);
    const target = s.owners[f.home] === f.id ? f.home : id;
    const focus = id >= 0 && f.id ? group[S.matchup(s, id).focus] : '';
    return btn(
      'locate:' + target,
      '<b class="rank-no">' +
        (id < 0 ? '–' : i + 1) +
        '</b>' +
        flag(f.home) +
        '<span class="rank-name"><b>' +
        html(f.name) +
        '</b><small>' +
        html(f.id ? f.personality : 'Your empire') +
        (focus ? ' · ' + focus : '') +
        '</small></span>' +
        '<span class="rank-size"><i style="background:' +
        f.color +
        ';width:' +
        Math.min(100, (100 * f.total) / Math.max(S.GOAL, positions[0].total)) +
        '%"></i></span>' +
        '<b>' +
        f.total +
        '</b><span>' +
        sizes[f.id] +
        '</span>',
      'rank-row' + (!f.id ? ' yours' : ''),
      id < 0 ? 'Out of the race' : 'Find ' + f.name + ' on the map',
      id < 0,
    );
  };
  return (
    '<section class="desk rank-desk"><div class="standings-board">' +
    '<div class="rank-label"><span>Empire</span><span>Countries</span><span>Units</span></div>' +
    positions.map(row).join('') +
    '</div><div class="rank-race">' +
    '<h3>' +
    icon('Trophy') +
    ' ' +
    (s.winner === null ? 'Race to ' + S.GOAL : html(s.factions[s.winner].name) + ' won!') +
    '</h3>' +
    '<p>' +
    (s.winner === null
      ? 'Choose a flag to see an empire on the map. The first to hold ' + S.GOAL + ' countries wins.'
      : 'Keep playing to unite the world.') +
    '</p>' +
    difficulty() +
    '<div class="pair">' +
    btn('goals', icon('Target') + ' Goals', 'secondary') +
    btn('recap:standings', icon('History') + ' Time-lapse', 'secondary') +
    '</div>' +
    '<div class="other-medals">' +
    (s.medals.length
      ? icon('Medal') + ' ' + s.medals.map(html).join(' · ')
      : 'Complete a project or expand to earn a medal.') +
    '</div>' +
    '</div></section>'
  );
}

export function preferences({ s, prefs, clock, btn, icon, difficulty }) {
  const option = (key, label) =>
    '<label class="setting">' +
    label +
    '<input data-setting="' +
    key +
    '" type="checkbox" ' +
    (prefs[key] ? 'checked' : '') +
    '></label>';
  const select = (key, label, list) =>
    '<label class="setting">' +
    label +
    '<select data-setting="' +
    key +
    '">' +
    list
      .map(
        ([v, text]) =>
          '<option value="' + v + '" ' + (v === prefs[key] ? 'selected' : '') + '>' + text + '</option>',
      )
      .join('') +
    '</select></label>';
  return (
    '<div class="desk preferences"><section>' +
    difficulty() +
    '<h3>' +
    icon('Settings2') +
    ' Map & scenes</h3>' +
    select('controls', 'Controls', [
      ['trackpad', 'Trackpad'],
      ['mouse', 'Mouse'],
    ]) +
    '<small>Slide two fingers to move. Pinch to zoom. Shift-drag to turn or tilt.</small>' +
    select('quality', 'Graphics', [
      ['low', 'Low'],
      ['balanced', 'Balanced'],
      ['high', 'High'],
    ]) +
    option('motion', 'Animation') +
    select('cinema', 'Show scenes', [
      ['all', 'All arrivals'],
      ['battles', 'Battles only'],
      ['off', 'Replays only'],
    ]) +
    '<small>News keeps 12 replays. Turn on Animation for automatic scenes.</small>' +
    '</section><section>' +
    '<h3>' +
    icon('Volume2') +
    ' Audio</h3>' +
    option('music', 'Orchestral music') +
    option('sound', 'Sound effects') +
    '<h3>' +
    icon('Save') +
    ' Save & transfer</h3>' +
    '<p>Use the same game folder and browser profile. Keep backups private.' +
    (clock.enabled
      ? ' They include your campaign, math journal, play time and a parent PIN verifier.'
      : ' They include your campaign and any earlier progress.') +
    '</p>' +
    '<div class="pair">' +
    btn('backup', icon('Download') + ' Download backup', 'secondary') +
    btn('restore', icon('Upload') + ' Restore backup', 'secondary') +
    '</div>' +
    '<h3>' +
    icon('Map') +
    ' Campaign</h3><small>Each border design has its own save.</small>' +
    '<div class="' +
    (s ? 'pair' : '') +
    '">' +
    btn('borders', icon('Map') + ' Create countries & edit borders', 'secondary full') +
    (s ? btn('new', icon('RotateCcw') + ' New world', 'secondary full') : '') +
    '</div>' +
    btn('about', icon('Info') + ' About Atlas Command', 'textlink full') +
    '</section></div>'
  );
}

// The same country picker serves new frontiers and diplomacy. Keep an
// empire's agreements together even when it owns dozens of countries.
export function directory({
  s,
  diplomacy,
  signedFirst,
  nations,
  icon,
  btn,
  html,
  flag,
  name,
  cap,
  clean,
  dialog,
  modal,
}) {
  const front = new Set(S.frontier(s));
  const party = (id) => (s.owners[id] > 0 ? 'rival' + s.owners[id] : 'country' + id);
  const parties = new Map();
  const rows = [];
  for (const { id } of nations) {
    if (diplomacy ? s.owners[id] === 0 : !front.has(id)) continue;
    const owner = s.factions[s.owners[id]];
    const pact = S.relation(s, id);
    const key = party(id);
    const terms = [nations[id].code, cap(id).name, nations[id].name, name(id)].map(clean);
    if (diplomacy && parties.has(key)) {
      const row = parties.get(key);
      row.terms.push(...terms);
      row.near ||= front.has(id);
      if (id === owner.home) row.id = id;
      continue;
    }
    const row = {
      id,
      owner,
      pact,
      terms,
      near: front.has(id),
      title: diplomacy && owner ? owner.name : name(id),
      cost: diplomacy ? 0 : S.matchup(s, id).cost,
    };
    if (owner) terms.push(clean(owner.name));
    parties.set(key, row);
    rows.push(row);
  }
  const total = rows.filter((r) => r.pact).length;
  const filters = diplomacy ? ['Find a partner', 'Signed · ' + total] : ['All', 'Independent', 'Rivals'];
  let filter = Number(diplomacy && signedFirst && total > 0);
  let page = 0;
  const size = 10,
    list = dialog.querySelector.bind(dialog);
  const local = new Map();
  if (!diplomacy)
    for (const u of s.units)
      if (u.owner && !u.transit && !u.move && u.owner === s.owners[u.country])
        local.set(u.country, (local.get(u.country) ?? 0) + 1);
  modal(
    diplomacy ? 'Agreements' : 'Available countries',
    '<section class="desk directory"><div class="country-query"><label>' +
      icon('Search') +
      '<input type="search" placeholder="Country or capital" aria-label="Filter by country or capital"></label>' +
      filters
        .map((label, i) => '<button type="button" data-filter="' + i + '">' + label + '</button>')
        .join('') +
      '</div><div class="country-cards"></div><div class="pagination"><small class="counts" aria-live="polite"></small>' +
      '<div class="row"><button type="button" class="secondary" data-page="-1" aria-label="Previous page">' +
      icon('ArrowLeft') +
      '</button>' +
      '<b></b><button type="button" class="secondary" data-page="1" aria-label="Next page">' +
      icon('ArrowRight') +
      '</button></div></div>' +
      '<small class="directory-hint">' +
      (diplomacy
        ? 'Signing a deal blocks attacks. One deal covers every country in a rival empire.'
        : 'Choose a flag to inspect the country. The influence price depends on the troops you send.') +
      '</small></section>',
  );
  const query = list('.country-query input');
  const choices = list('.country-cards');
  const row = ({ id, owner, title, cost, pact, near }) => {
    const units = local.get(id) ?? 0;
    const detail = diplomacy
      ? owner
        ? S.total(s, owner.id) + ' held · ' + owner.personality
        : cap(id).name + ' · Independent'
      : owner
        ? owner.name + ' · ' + units + ' stationed'
        : cap(id).name + ' · Independent';
    const right = diplomacy
      ? pact
        ? html(S.PACTS[pact].name)
        : near
          ? 'Nearby'
          : ''
      : icon('Compass') + ' From ' + cost;
    return btn(
      (diplomacy ? 'talk:' : 'locate:') + id,
      flag(diplomacy && owner ? owner.home : id) +
        '<span class="rank-name"><b>' +
        html(title) +
        '</b><small>' +
        html(detail) +
        '</small></span>' +
        '<span class="country-cost">' +
        right +
        '</span>' +
        icon('ChevronRight'),
      'country-card',
      title + ' · ' + detail,
    );
  };
  function display() {
    const q = clean(query.value);
    const matches = rows
      .filter((r) =>
        diplomacy ? Number(!!r.pact) === filter : filter === 0 || Number(!!r.owner) === filter - 1,
      )
      .filter((r) => r.terms.some((k) => k.includes(q)))
      .sort(
        (a, b) =>
          (q ? Number(b.terms.includes(q)) - Number(a.terms.includes(q)) : 0) ||
          Number(b.near) - Number(a.near) ||
          a.cost - b.cost ||
          a.title.localeCompare(b.title),
      );
    const pages = Math.ceil(matches.length / size);
    page = Math.max(0, Math.min(page, pages - 1));
    for (const button of dialog.querySelectorAll('[data-filter]'))
      button.setAttribute('aria-pressed', String(+button.dataset.filter === filter));
    choices.innerHTML =
      matches
        .slice(page * size, (page + 1) * size)
        .map(row)
        .join('') ||
      '<p>' +
        (q
          ? 'No results here. Try another name or filter.'
          : filter && diplomacy
            ? 'Your agreements will appear here.'
            : 'No countries here yet.') +
        '</p>';
    list('.pagination .row').hidden = pages <= 1;
    list('.pagination b').textContent = page + 1 + ' / ' + pages;
    list('[data-page="-1"]').disabled = page === 0;
    list('[data-page="1"]').disabled = page >= pages - 1;
    list('.counts').textContent = matches.length + (matches.length === 1 ? ' result' : ' results');
  }
  query.oninput = () => {
    page = 0;
    display();
  };
  query.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) choices.querySelector('button')?.click();
  };
  for (const tab of dialog.querySelectorAll('[data-filter]'))
    tab.onclick = () => {
      filter = Number(tab.dataset.filter);
      page = 0;
      display();
    };
  for (const next of dialog.querySelectorAll('[data-page]'))
    next.onclick = () => {
      page += Number(next.dataset.page);
      display();
    };
  display();
  query.focus({ preventScroll: true });
}

export function greatProjects({ s, icon, btn, show, flag, progressBar }) {
  const projects = S.greatProjects(s);
  const unlocked = projects[0].unlocked;
  const earned = projects.every((p) => p.done);
  const header = earned
    ? 'Both rewards are yours. Keep the sites connected to see them on the map.'
    : unlocked
      ? 'Choose one at a time. You can switch any time and keep what you build.'
      : 'Grow to 5 countries to choose a Great Project. Buildings you finish now count too.';
  function card(p) {
    const full = p.plan.length === p.target;
    const list = p.plan
      .map(({ id, built, days }, i) => {
        const title = built ? 'Ready' : days ? days + (days === 1 ? ' day' : ' days') : 'Build';
        const action = built ? 'locate:' + id : 'projectSite:' + id + ',' + p.key;
        return btn(
          action,
          `<i>${i + 1}</i>${flag(id)}<b>${show(id)}</b>
        <span>${title}${icon(built ? 'Check' : days ? 'Timer' : 'ChevronRight')}</span>`,
          'station' + (built ? ' ready' : ''),
        );
      })
      .join('');
    let action;
    if (!p.unlocked) action = btn('front', icon('Compass') + ' Find a neighbor', 'secondary full');
    else if (p.done && p.connected)
      action = btn(
        'landmark:' + p.key,
        icon('Focus') + (p.key === 'rail' ? ' Ride the train' : ' See the observatory'),
        'primary full',
      );
    else if (!p.active && !p.done)
      action = btn(
        'ambition:' + p.key,
        icon(p.connected ? 'Medal' : 'Star') +
          (p.connected ? ' Claim reward' : s.ambition ? ' Switch to this goal' : ' Choose this goal'),
        'primary full',
      );
    else if (!full) action = btn('front', icon('Compass') + ' Find a new site', 'secondary full');
    else {
      const next =
        p.plan.find((st) => !st.built && !st.days && S.canBuild(s, st.id, p.key).ok) ??
        p.plan.find((st) => !st.built && !st.days);
      action = next
        ? btn(
            'projectSite:' + next.id + ',' + p.key,
            icon('Hammer') + ' Plan in <span>' + show(next.id) + '</span>',
            'primary full',
          )
        : btn('close', icon('Timer') + ' Building · Return to map', 'secondary full');
    }
    const missing =
      p.key === 'rail'
        ? 'Find 3 neighboring countries with space for railways.'
        : 'Find 2 countries with a free building site.';
    return `<article class="wonder ${p.key} ${p.active ? 'active' : ''}">
      <div class="wonder-title">
        <b>${p.name}</b>
        <span>${p.done ? icon('Medal') + ' Earned' : p.active ? icon('Star') + ' Active' : p.current + ' of ' + p.target}</span>
      </div>
      <div class="wonder-hero">
        <div class="prize" aria-hidden="true"></div>
        <div><small>Reward</small><strong>${p.prize}</strong><span>${p.bonus}</span></div>
      </div>
      <p>${p.goal}</p>
      ${progressBar(p.current, p.target)}
      <div class="stations">${list}${full ? '' : '<small>' + missing + '</small>'}</div>
      ${action}
    </article>`;
  }
  return `<section class="desk great-desk">
    <div class="goal-top">${btn('goals', icon('ArrowLeft') + ' Goals', 'secondary')}
      <small>${header}</small></div>
    <div class="wonder-cards">${projects.map(card).join('')}</div>
  </section>`;
}
