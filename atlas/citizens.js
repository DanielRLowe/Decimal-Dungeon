import { mount as diplomacy } from './diplomacy.js';
import { mount as supply } from './supply.js';
import { mount as pachinko } from './pachinko.js';

const S = AtlasStrategy,
  C = S.citizens;
const arcade = { diplomacy, supply, pachinko };
const descriptions = {
  diplomacy: 'Higher or lower? Win 3 rounds in 30 seconds.',
  supply: 'Swap tiles to make rows of 3. Beat the 45-second clock!',
  pachinko: '8 shuffled boards. Hit 10 stars with 7 balls!',
};
const art = {
  diplomacy: `<g stroke="#ffdc92" stroke-width="2.5">
    <g transform="translate(28 14) rotate(-17 20 26)"><rect width="39" height="52" rx="6" fill="#914258"/><rect x="5" y="5" width="29" height="42" rx="3" fill="#4c2844"/><path d="M20 14l9 12-9 12-9-12z" fill="#ffb264"/></g>
    <g transform="translate(57 11) rotate(12 19 27)"><rect width="39" height="52" rx="6" fill="#fff5d8"/><path fill="#d64d53" stroke="none" d="M19 19C5 6 1 25 19 36C39 25 32 6 19 19Z"/><path d="M6 6v5m27 30v5" stroke="#d64d53"/></g></g>`,
  supply: `<g transform="translate(25 12) rotate(-6 35 27)">${['#fb6978', '#ffc846', '#71dffe', '#6ae7ba', '#ffc846', '#ab92ff', '#fb6978', '#ffc846', '#6ae7ba'].map((color, i) => `<g transform="translate(${(i % 3) * 24} ${Math.floor(i / 3) * 20})"><rect width="21" height="17" rx="5" fill="${color}" stroke="#fff8"/><path d="M5 4h7" stroke="white" stroke-width="2" stroke-linecap="round"/>${i % 3 === 1 ? '<circle cx="11" cy="10" r="4" stroke="#d07818" fill="#ffed75"/>' : ''}</g>`).join('')}</g>`,
  pachinko: `<g fill="#a3e7ff" stroke="#fff" stroke-width="1.5">
  <path d="M19 17L52 46L80 12L98 32" fill="none" stroke-dasharray="3 4"/>
  <circle cx="19" cy="17" r="5"/><circle cx="80" cy="12" r="5"/><circle cx="29" cy="58" r="5"/><circle cx="85" cy="57" r="5"/>
  <circle cx="98" cy="32" r="9" fill="#fa7383"/><circle cx="95" cy="29" r="2" fill="white"/>
  <path d="M54 13L61 28L78 30L65 42L68 59L53 51L38 59L41 42L29 30L46 28Z" fill="#ffcb3e" stroke="#fff2ac" stroke-width="3" stroke-linejoin="round"/></g>`,
};
function artwork(key) {
  return `<svg viewBox="0 0 120 80" aria-hidden="true"><g fill="#fff4a9"><path d="M9 32l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM110 4l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><circle cx="111" cy="55" r="2"/><circle cx="31" cy="7" r="1.8"/></g>${art[key]}</svg>`;
}
function mood(c) {
  return c.rebels ? 'rebel' : c.unrest ? 'low' : c.happiness >= 80 ? 'high' : 'calm';
}
function meter(c) {
  return `<span class="joy-track" role="meter" aria-label="Happiness" aria-valuenow="${c.happiness}" aria-valuemin="0" aria-valuemax="100"><i style="width:${c.happiness}%"></i></span>`;
}
const checks = (c) => c.unrest + (c.unrest === 1 ? ' check' : ' checks');
const status = (c) =>
  c.rebels
    ? 'Rebels × ' + c.rebels
    : c.unrest
      ? (C.urgent(c) ? 'Unrest' : 'Healing') + ' · ' + checks(c)
      : C.tier(c);
function outlook(c) {
  if (c.rebels) return c.defectors.length + ' switched sides';
  if (c.happiness >= 50) return c.venue === 3 ? 'Protected even in battle' : C.venues[c.venue].name;
  const min = Math.min(c.unrest ? 4 : 2, 50 - c.happiness),
    max = Math.min(min + 2, 50 - c.happiness);
  return (
    '+' + min + (max === min ? '' : '–' + max) + ' in ' + c.moodDays + (c.moodDays === 1 ? ' day' : ' days')
  );
}
const output = (c) =>
  C.rate(c) > 1 ? '+25% production' : C.rate(c) < 1 ? 'Half production' : 'Normal production';

export function citizenUI({
  state,
  dialog,
  btn,
  icon,
  html,
  flag,
  name,
  modal,
  accept,
  error,
  sound,
  motion,
  save,
  resume,
  render,
  locked,
  recordBattle,
}) {
  let cleanup = null;
  function stop() {
    cleanup?.();
    cleanup = null;
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) stop();
  });
  function warning(id) {
    const count = state().units.filter((u) => !u.owner && !u.move && !u.transit && u.country === id).length;
    return count
      ? count + (count === 1 ? ' troop could switch sides.' : ' troops could switch sides.')
      : 'Get to 40% to prevent a rebellion.';
  }
  function panel(id) {
    const c = state().countries[id];
    return `<div class="joy-panel ${mood(c)}"><div>${btn('citizens', icon('Users') + ' Happiness', 'textlink', 'See all citizens (H)')}<b>${c.happiness}% · ${status(c)}</b></div>
      ${meter(c)}
      ${c.unrest ? '<small>' + (C.urgent(c) ? warning(id) : 'Peace will heal unrest.') + ' ' + outlook(c) + '</small>' : ''}
      ${btn('festival:' + id, icon(c.rebels ? 'Shield' : 'Sparkles') + (c.rebels ? ' Reconquer or celebrate' : ' Boost Happiness'), 'full joy-open', c.rebels ? 'Send troops to reconquer or reach 40% happiness with a festival.' : output(c) + ' · ' + C.venues[c.venue].name + ' · Host a festival')}</div>`;
  }
  function rows(s) {
    return s.owners
      .flatMap((owner, i) => (owner === 0 ? [i] : []))
      .sort((a, b) => {
        const x = s.countries[a],
          y = s.countries[b];
        return (
          y.rebels - x.rebels ||
          Number(!!y.unrest) - Number(!!x.unrest) ||
          (x.unrest ? C.compareNeeds(x, y) : 0) ||
          x.happiness - y.happiness ||
          name(a).localeCompare(name(b))
        );
      });
  }
  function summary(s) {
    let count = 0,
      sum = 0,
      gold = 0,
      unrest = 0,
      urgent = 0,
      healing = 0,
      rebels = 0;
    s.countries.forEach((c, i) => {
      if (s.owners[i] !== 0) return;
      count++;
      sum += c.happiness;
      if (c.rebels) rebels++;
      else if (c.happiness < 50) {
        healing++;
        if (c.unrest) unrest++;
        if (C.urgent(c)) urgent++;
      } else if (c.happiness >= 80) gold++;
    });
    return { count, avg: Math.round(sum / count), gold, unrest, rebels, healing, urgent };
  }
  function link() {
    const { avg, rebels, unrest, urgent } = summary(state());
    return btn(
      'citizens',
      icon(rebels || urgent ? 'TriangleAlert' : 'Users') +
        `<span>Citizens</span><b class="end">${rebels ? rebels + ' rebelling' : urgent ? urgent + (urgent === 1 ? ' needs help' : ' need help') : unrest ? unrest + ' healing' : avg + '% happy'}</b>`,
      'full rival joy-link' + (rebels || urgent ? ' urgent' : ''),
      'Citizen happiness and festivals (H)',
    );
  }
  function regions(s, ids) {
    return ['continent', 'region']
      .map((scope) => {
        const seen = new Set();
        const places = [];
        for (const id of ids) {
          const a = C.area(s, id, scope);
          if (seen.has(a.label)) continue;
          seen.add(a.label);
          const host = a.ids.reduce(
            (best, i) => (s.countries[i].venue > s.countries[best].venue ? i : best),
            a.ids[0] ?? id,
          );
          places.push({ id: host, a });
        }
        places.sort((x, y) => Number(y.a.complete) - Number(x.a.complete));
        return (
          '<h3>' +
          (scope === 'region' ? 'Regions' : 'Continents') +
          '</h3>' +
          places
            .map(({ id, a }) => {
              const lowest = a.ids.length ? Math.min(...a.ids.map((i) => s.countries[i].happiness)) : 0;
              return `<div class="joy-row"><div><b>${html(a.label)}</b><small>${a.held} of ${a.size} countries · ${a.ids.length ? 'Lowest ' + lowest + '%' : 'Rebellion'}</small></div>
          ${btn('festival:' + id + ',' + scope, a.complete ? 'Host festival' : 'Keep expanding', 'secondary', '', !a.complete || !a.ids.length)}</div>`;
            })
            .join('')
        );
      })
      .join('');
  }
  function peace(s, info) {
    if (!info.unrest)
      return `<div class="joy-peace">${icon('Shield')}<div>
        <b>Peace keeps happiness safe</b>
        <small>${info.healing ? info.healing + (info.healing === 1 ? ' country is' : ' countries are') + ' healing toward 50% for free.' : 'Only a battle in a country can lower its happiness.'} ${info.rebels ? 'Choose Reclaim to end a rebellion.' : 'Festivals are optional.'}</small>
      </div></div>`;
    const { ids, cost, total } = C.reliefPlan(s);
    const label = !ids.length
      ? 'Need ' + C.AID_COST + ' points'
      : (ids.length === total ? 'Help all' : 'Help ' + ids.length) + ' · ' + cost.toLocaleString() + ' pts';
    const advice = info.urgent
      ? info.urgent +
        (info.urgent === 1 ? ' country may' : ' countries may') +
        ' need help to avoid rebellion.'
      : 'Peace will heal this unrest for free.';
    return `<div class="joy-peace${info.urgent ? ' caution' : ''}">${icon(info.urgent ? 'TriangleAlert' : 'Shield')}<div>
        <b>${advice}</b>
        <small>Back to 50% · ${C.AID_COST} points each · Most urgent first · ${s.points.toLocaleString()} available</small>
      </div>${btn('autoFestival:relief', label, 'primary', '', !ids.length)}</div>`;
  }
  function dashboard(tab) {
    const s = state(),
      ids = rows(s),
      info = summary(s),
      { avg, gold, rebels, unrest, count } = info;
    const regional = tab === 'regions';
    const list = regional
      ? regions(s, ids)
      : ids
          .map((i) => {
            const c = s.countries[i];
            return `<div class="joy-row ${c.unrest && !C.urgent(c) ? 'calm' : mood(c)}">${btn('inspect:' + i, flag(i) + html(name(i)), 'joy-name', 'Find ' + name(i) + ' on the map')}
      <div class="joy-value"><b>${c.happiness}% · ${status(c)}</b>${meter(c)}<small>${outlook(c)}${C.urgent(c) ? ' · ' + warning(i) : ''}</small></div>
      ${btn('festival:' + i, c.rebels ? 'Reclaim' : 'Boost Happiness', 'joy-open')}</div>`;
          })
          .join('');
    modal(
      'Citizen happiness',
      `<section class="joy-content joy-dashboard">
      <div class="joy-stats"><div>Average<b>${avg}%</b></div><div class="high">Golden Age<b>${gold}</b></div><div class="low">Unrest<b>${unrest}</b></div><div class="rebel">Rebellions<b>${rebels}</b></div></div>
      ${peace(s, info)}
      ${count === s.owners.length ? `<div class="joy-goal">${icon('Trophy')} <b>Happy world · ${s.civic.days} days · Best ${s.civic.best}</b><small>${s.civic.best >= C.STREAK ? 'Medal earned! How long can you keep the streak?' : 'Keep every country at 40% or higher for ' + C.STREAK + ' days to win a medal.'}</small></div>` : ''}
      <details><summary>How do I keep everyone happy?</summary>
      <p>Only the country under attack loses happiness, usually 6–10 points. A peace agreement can stop the battle. A fair or stadium helps, and a park prevents the loss completely.</p>
      <p>Every 10–14 days, countries below 50% gain 2–4 happiness. Below 40%, they gain 4–6 but produce half as much. Get back to 40% within 3 checks or troops there join a rebellion. Repeat attacks can make help necessary.</p>
      <p>Host a festival, fly a delivery or use Help all. At 80%, earn 25% more resources and troops per point. Peace keeps this bonus even as your empire grows.</p></details>
      <div class="joy-tabs">${btn('citizens', 'Countries · ' + count, regional ? '' : 'active')}${btn('citizens:regions', icon('Globe') + ' Regional festivals', regional ? 'active' : '')}</div>
      <div class="joy-list" tabindex="0" role="region" aria-label="${regional ? 'Regions and continents' : 'Countries'}">${list}</div></section>`,
    );
  }
  function battle(id) {
    const s = state(),
      c = s.countries[id],
      { count, troops, us } = C.fightInfo(s, id);
    const ready = troops.length >= count;
    const types = Object.keys(S.TROOPS)
      .map((type) => {
        const n = c.defectors.filter((u) => u.type === type).length;
        return n ? S.TROOPS[type].name + ' × ' + n : '';
      })
      .filter(Boolean)
      .join(' · ');
    modal(
      'Rebellion in ' + name(id),
      `<section class="joy-content rebel">
      <div class="joy-result">${flag(id)}<h3>${count} rebel ${count === 1 ? 'unit' : 'units'} · ${troops.length} of yours here</h3>
      ${meter(c)}<p>${c.happiness}% happy · Half production</p>
      ${types ? '<b>' + c.defectors.length + ' switched sides</b><small>' + types + '</small>' : ''}
      ${c.retakeDay ? '<small>Reinforcements due by day ' + c.retakeDay + '.</small>' : ''}
      <p>${ready ? 'Your troops are ready. You could lose up to ' + us.max + ' of them.' : 'Send ' + (count - troops.length) + ' more to fight on arrival, or train them here.'} Defeat the rebels to restore happiness to 50%.</p>
      ${btn((ready ? 'fightRebels:' : 'defend:') + id, icon('Shield') + (ready ? ' Reconquer ' + html(name(id)) : ' Send troops to reconquer'), 'primary')}</div>
      <div class="joy-actions">${ready ? btn('defend:' + id, 'Send more troops', 'secondary') : ''}${btn('train:' + id, 'Train loyal troops', 'secondary')}${btn('citizens', 'All citizens', 'textlink')}</div>
      <p>Or win people back. Reach 40% happiness to end the rebellion peacefully. Troops who switched sides won’t return.</p>
      <div class="joy-arcade">${Object.keys(arcade)
        .map((k) => card(s, id, 'local', C.area(s, id, 'local'), k))
        .join('')}</div>
      <small class="joy-fee">Cards cost ${C.FEE} points if you lose or leave. You have ${s.points.toLocaleString()}.</small></section>`,
    );
  }
  function card(s, id, scope, group, key) {
    const game = C.games[key],
      open = game.level <= group.venue;
    const noFee = key === 'diplomacy' && s.points < C.FEE;
    const label = open
      ? noFee
        ? 'Need ' + C.FEE + ' points'
        : 'Play'
      : 'Build ' + C.venues[game.level].name;
    return btn(
      'playFestival:' + id + ',' + scope + ',' + key,
      `<span class="joy-art">${artwork(key)}</span><b>${game.name}</b><strong>${key === 'diplomacy' ? '' : 'Up to '}+${game.max}%</strong><small>${descriptions[key]}</small>
       <span class="joy-play">${icon(open ? 'CirclePlay' : 'Hammer')} ${label}</span>`,
      'joy-game joy-' + key,
      '',
      !open || noFee,
    );
  }
  function festival(id, scope = 'local') {
    const s = state(),
      c = s.countries[id];
    const group = C.area(s, id, scope);
    if (!group?.complete) return dashboard('regions');
    if ((scope === 'local' && c.rebels) || !group.ids.length) return battle(id);
    const local = scope === 'local',
      current = C.venues[c.venue],
      next = C.venues[c.venue + 1];
    const allowed = C.venueCheck(s, id);
    const venue = next
      ? `<div><b>${next.name}</b> · ${next.points} points + ${next.materials} materials
        <small>${next.relief === 10 ? 'No happiness loss in battle' : 'Save ' + next.relief + ' happiness per battle'} · Never below ${next.floor}% · ${['Unlock Match-3', 'Unlock Pachinko', 'Prevents unrest'][c.venue]}</small></div>
        ${btn('venue:' + id, allowed.ok ? icon('Hammer') + ' Build' : allowed.reason, 'secondary', '', !allowed.ok)}`
      : '<b>Top venue built · Safe from unrest</b>';
    const scopes = ['local', 'region', 'continent']
      .map((k) => {
        const a = C.area(s, id, k);
        return btn(
          'festival:' + id + ',' + k,
          (k === 'local' ? flag(id) : icon('Globe')) +
            html(a.label) +
            (a.complete ? '' : ' · ' + a.held + '/' + a.size),
          k === scope ? 'active' : '',
          a.complete ? 'Celebrate in ' + a.label : 'Control every country here to celebrate together',
          !a.complete,
        );
      })
      .join('');
    const effect = `<div class="joy-head ${mood(c)}"><div><b>${c.happiness}% · ${status(c)}</b> · ${output(c)}${meter(c)}</div>
      <small>${c.happiness < 50 ? outlook(c) : current.name + (current.floor ? ' · Never below ' + current.floor + '%' : '')}<br>${C.urgent(c) ? warning(id) : c.unrest ? 'Peace will heal unrest for free.' : c.venue === 3 ? 'Protected even in battle' : 'Safe in peace'}</small></div>`;
    const summary = `<div class="joy-head"><div><b>One game helps ${group.ids.length} ${group.ids.length === 1 ? 'country' : 'countries'}.</b><small>${group.size - group.ids.length ? group.size - group.ids.length + ' in rebellion must wait. ' : ''}Best venue · ${C.venues[group.venue].name}</small></div></div>`;
    const host = `<div><b>Auto-host · +30% happiness</b><small>Celebrate without playing a game.</small></div>${btn('autoFestival:' + id + ',' + scope, icon('Coins') + ' Pay ' + group.price.toLocaleString() + ' points', 'secondary', '', s.points < group.price || group.ids.every((i) => s.countries[i].happiness === 100))}`;
    modal(
      'Host a festival',
      `<section class="joy-content">
      <div class="joy-tabs">${scopes}</div>${local ? effect : summary}
      <div class="joy-arcade">${Object.keys(arcade)
        .map((k) => card(s, id, scope, group, k))
        .join('')}</div>
      <small class="joy-fee">Cards cost ${C.FEE} points if you lose or leave. The other games are free.</small>
      <div class="joy-venue">${local ? venue : host}</div>
      <div class="joy-actions">${btn('citizens', icon('Users') + ' All citizens', 'textlink')}<small>${icon('Coins')} ${s.points.toLocaleString()} points${local ? ' · ' + c.materials + ' materials' : ''}</small></div></section>`,
    );
  }
  function result(id, scope, r, detail) {
    if (!r.ok) return error(r.reason);
    const s = state(),
      c = s.countries[id],
      group = C.area(s, id, scope);
    const local = scope === 'local';
    const gained = r.amount ? '+' + r.amount + '% happiness' : 'Try again?';
    if (local && r.saved) detail += ' Peace restored!';
    else if (local && c.rebels) detail += ' Reach 40% to restore peace.';
    if (r.amount) sound(784);
    modal(
      group.label + ' festival',
      `<section class="joy-content"><div class="joy-result ${mood(c)}">
      ${icon(r.amount ? 'Trophy' : 'Star')}<h2>${gained}</h2><p>${html(detail)}</p>
      ${local ? `<b>${html(name(id))} · ${c.happiness}% · ${status(c)}</b>${meter(c)}` : `<b>${r.helped} helped · ${r.saved} rescued from unrest</b>`}
      ${r.amount ? '<small>Happiness stops at 100%.</small>' : ''}</div>
      <div class="joy-actions">${btn('citizens' + (local ? '' : ':regions'), local ? 'All citizens' : 'Other regions', 'textlink')}${btn('festival:' + id + ',' + scope, 'More festivals', 'secondary')}${btn(locked() ? 'time' : 'close', locked() ? 'Math break' : 'Back to map', 'primary')}</div></section>`,
    );
  }
  function play(id, scope, key) {
    const s = state(),
      ticket = C.start(s, id, scope, key);
    if (!ticket.ok) return error(ticket.reason);
    if (key === 'diplomacy') {
      resume();
      save();
      render();
    }
    const location = C.area(s, id, scope);
    modal(C.games[key].name + ' · ' + location.label, `<section class="festival-play ${key}"></section>`);
    const root = dialog.querySelector('.festival-play');
    cleanup = arcade[key](root, {
      country: name(id),
      flag: flag(id),
      code: DungeonCampaign.NATIONS[id].code,
      sound,
      motion: motion(),
      seed: crypto.getRandomValues(new Uint32Array(1))[0],
      finish({ boost, summary }) {
        if (!dialog.open || !root.isConnected || state() !== s) return;
        stop();
        const r = C.finish(s, ticket, boost);
        if (r.ok) {
          if (boost) resume();
          save();
          render();
        }
        result(
          id,
          scope,
          r,
          summary +
            (key === 'diplomacy' ? (boost ? ' Your 5 points are back.' : ' You spent 5 points.') : ''),
        );
      },
    });
  }
  function action(a, val = '') {
    const [place, scope, key] = val.split(','),
      id = Number(place),
      s = state();
    switch (a) {
      case 'citizens':
        return dashboard(val);
      case 'festival':
        return festival(id, scope);
      case 'playFestival':
        return play(id, scope, key);
      case 'venue': {
        const r = C.build(s, id);
        if (accept(r)) {
          sound(670);
          festival(id);
        }
        return;
      }
      case 'autoFestival': {
        if (val === 'relief') {
          const r = C.relief(s);
          if (accept(r, r.message, false)) sound(784);
          return;
        }
        const r = C.host(s, id, scope);
        if (accept(r)) result(id, scope, r, 'The whole region celebrated together!');
        return;
      }
      case 'fightRebels': {
        let replay;
        const r = C.fight(s, id, (event) => {
          replay = recordBattle(event);
        });
        if (accept(r, 'Reconquered ' + name(id) + ' · ' + r.lost + ' lost · Happiness restored to 50%.')) {
          sound(660);
          replay?.();
        }
      }
    }
  }
  return { panel, link, summary, action, stop, playing: () => !!cleanup };
}
