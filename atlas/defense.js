import { coverPlan, recommendProject, recommendRecruit, battleNote } from './deployment.js';

const S = AtlasStrategy;
const number = (count, noun) =>
  count + ' ' + (count === 1 ? noun : noun === 'country' ? 'countries' : noun + 's');

export function overview({ s, rows, pockets, lossAt, btn, icon, flag, html, show, modal, section }) {
  const { warningLimit, nextReserve } = S.empire(s);
  const moves = coverPlan(s, rows);
  const advice = recommendRecruit(s, rows, lossAt);
  const project = recommendProject(s, rows);
  const ready = S.readyUnits(s).length;
  const moving = s.units.filter((u) => !u.owner && !u.transit && u.move).length;
  const guarded = rows.filter((r) => r.guards).length;
  const onDuty = s.squads.filter((g) => g.guard).length;
  const gaps = rows.filter((r) => !r.guards && !r.incoming);
  const swatch = (color) => '<i class="d-swatch" style="background:' + color + '"></i>';
  function border(row) {
    const tone = row.due ? 'danger' : row.guards ? 'safe' : row.incoming ? 'coming' : 'gap';
    const guards = row.guards ? number(row.guards, 'guard') : row.incoming ? '' : 'Unguarded';
    const info = [
      guards,
      row.incoming ? row.incoming + ' on the way' : '',
      row.late ? row.late + ' arriving late' : '',
      row.due && row.guards ? battleNote(S.defenseEstimate(s, row.id)) : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const deadline = row.due ? 'Day ' + row.due : number(row.rivals, 'rival border');
    return btn(
      'defend:' + row.id,
      flag(row.id) +
        '<span><b>' +
        show(row.id) +
        '</b><small>' +
        info +
        '</small></span><strong>' +
        deadline +
        '</strong>' +
        icon('ChevronRight'),
      'd-item ' + tone,
    );
  }
  function pocket(row) {
    const remaining = row.required - row.days;
    return btn(
      'inspect:' + row.id,
      flag(row.id) +
        '<span><b>' +
        show(row.id) +
        '</b><small>' +
        (row.eligible ? 'Joins in ' + number(remaining, 'day') + ' if still surrounded' : html(row.reason)) +
        '</small></span>' +
        (row.discount ? '<strong>Half cost</strong>' : '') +
        icon('ChevronRight'),
      'd-item gold',
    );
  }
  const choose = (a, label, count) =>
    btn('command:' + a, label + ' · ' + count, section === a ? 'active' : '');
  const tab =
    section === 'pockets'
      ? pockets.map(pocket).join('') ||
        '<p>Hold all of a country’s neighboring territories, including sea connections, to surround it.</p>'
      : rows.map(border).join('') ||
        '<p>There are no exposed borders with rivals. Your home is always safe.</p>';
  const fromTo = moves
    .map(
      (m) =>
        '<div><span>' +
        html(S.TROOPS[m.type].name) +
        ' ' +
        m.id +
        '</span><span>' +
        show(m.from) +
        ' → <b>' +
        show(m.to) +
        '</b></span><small>Day ' +
        (s.day + m.days) +
        '</small></div>',
    )
    .join('');
  const arrival = advice && moves.find((m) => m.to === advice.id);
  const recruit = advice
    ? '<div class="d-priority"><div class="eyebrow">Recruit in ' +
      show(advice.id) +
      '</div><p>' +
      html(advice.reason) +
      (advice.cost > s.points ? ' Need ' + (advice.cost - s.points) + ' more points.' : '') +
      (arrival ? ' You can also move a group here for free by day ' + (s.day + arrival.days) + '.' : '') +
      '</p><div class="d-train">' +
      btn(
        'recruit:' + advice.id + ',' + advice.type,
        icon('Users') + ' Train 1 ' + html(S.TROOPS[advice.type].name) + ' · ' + advice.cost,
        'secondary',
        '',
        advice.cost > s.points,
      ) +
      btn('train:' + advice.id, 'Train multiple', 'secondary') +
      '</div></div>'
    : '';
  const build = project
    ? '<div class="d-priority"><div class="eyebrow">Develop ' +
      show(project.id) +
      '</div><p>' +
      html(project.reason) +
      ' Ready in ' +
      number(project.days, 'day') +
      ' · ' +
      project.materials +
      ' materials' +
      '.</p>' +
      btn(
        'invest:' + project.id + ',' + project.key,
        icon('Hammer') + ' Build ' + html(S.BUILDINGS[project.key].name) + ' · ' + project.cost,
        'secondary full',
      ) +
      '</div>'
    : '';
  const assignments = moves.length
    ? '<div class="d-routes">' +
      fromTo +
      '</div>' +
      btn(
        'cover',
        icon('ShieldCheck') + ' Send ' + number(moves.length, 'group') + ' · Free',
        'primary full',
      ) +
      '<small>One group per gap. Your last guard stays put. Confirming resumes time.</small>'
    : '<p>' +
      (gaps.length
        ? 'No spare group can reach these borders in time. Recruit locally or arrange an agreement.'
        : 'Every exposed border is guarded or has help on the way.') +
      '</p>';
  const status = (key, value, detail) =>
    '<div><span>' + key + '</span><b>' + value + '</b><small>' + detail + '</small></div>';
  modal(
    'Border command',
    '<section class="defense">' +
      '<div class="d-totals">' +
      status(
        'Empire',
        swatch(s.factions[0].color) + number(S.total(s), 'country'),
        nextReserve ? 'Free group at ' + nextReserve : 'All reserves earned',
      ) +
      status('Troops', ready + ' ready', moving + ' traveling') +
      status(
        'Guarded',
        guarded + ' / ' + rows.length,
        s.warnings.length + ' of ' + warningLimit + ' challenges',
      ) +
      status('Treasury', s.points + ' points', '+' + S.income(s) + ' per day') +
      '</div><div class="d-columns"><div class="d-left">' +
      '<div class="row between d-tabs">' +
      choose('borders', 'Borders', rows.length) +
      choose('pockets', 'Surrounded', pockets.length) +
      '</div>' +
      '<div class="d-list">' +
      tab +
      '</div><div class="row between d-footer">' +
      btn('units', icon('Users') + ' Troops', 'secondary') +
      btn('defenseMap', icon('Map') + ' Defense map', 'secondary') +
      '</div></div><div class="d-right">' +
      btn(
        'standing',
        icon('ShieldCheck') +
          '<span>Standing orders<small>' +
          (onDuty ? number(onDuty, 'group') + ' on guard duty' : 'Automatically follow a shifting border') +
          '</small></span>' +
          icon('ChevronRight'),
        'secondary d-standing',
      ) +
      '<div><div class="row between"><h3>Cover borders</h3><small>' +
      gaps.length +
      ' open</small></div>' +
      assignments +
      '</div>' +
      recruit +
      build +
      '</div></div></section>',
  );
  return moves;
}
