import { capacity, cargo, deliver, earnStamp, skyQuestion, upgrades } from './skyship.mjs';
import { miniature } from './headquarters.js';

// Travel and math share a single ship and passport. All spending happens
// on a fresh, validated manifest after the Launch button is pressed.
export function skyport({
  s,
  ship,
  selected,
  cinema,
  icon,
  flag,
  show,
  html,
  modal,
  dialog,
  save,
  sound,
  refresh,
  unlocked,
  math,
  animate,
}) {
  const S = AtlasStrategy;
  const owned = (id) => s.owners[id] === 0;
  const name = (id) => S.name(s, id);
  let site = owned(selected) ? selected : (s.warnings[0]?.target ?? s.home);
  const need = (id) =>
    s.warnings.some((w) => w.target === id)
      ? 'Challenge'
      : s.countries[id].rebels
        ? 'Rebels'
        : s.countries[id].unrest
          ? 'Unrest'
          : s.countries[id].queue
            ? 'Building'
            : '';
  const sites = s.owners
    .flatMap((owner, id) => (owner === 0 ? [id] : []))
    .sort((a, b) => Number(!!need(b)) - Number(!!need(a)) || name(a).localeCompare(name(b)));
  const control = (key, label, cls = 'secondary') =>
    '<button type="button" class="' + cls + '" data-sky="' + key + '">' + label + '</button>';
  const el = (sel) => dialog.querySelector(sel);
  const button = (key) => el('[data-sky="' + key + '"]');
  const fuel = () =>
    '<div class="sky-fuel">' +
    icon('Wind') +
    '<b>' +
    ship.fuel +
    ' / ' +
    capacity(ship) +
    ' fuel</b><small>' +
    (ship.fuel === capacity(ship) ? 'Full tank' : '+1 on day ' + ship.next) +
    '</small></div>';
  const counter = () => ship.ports.length + ' stamp' + (ship.ports.length === 1 ? '' : 's');
  const delivery = (id) => ({
    kind: 'flight',
    country: id,
    owner: -1,
    water: false,
    day: s.day,
    us: [0, 0, 0, 0],
    them: [0, 0, 0, 0],
    won: true,
    lost: 0,
    enemyLost: 0,
  });

  function hangar(message = '') {
    modal(
      'Skyship Aurora',
      `<section class="sky sky-hangar">
      <div class="sky-left">
        <div class="sky-banner"><div class="stage-view" aria-hidden="true"></div>${fuel()}</div>
        <div class="ship-log">
          <h3>${icon('Compass')} Flight log</h3>
          <p class="sky-report" role="status"></p>
          ${control('log', icon('BookOpen') + ' Passport · ' + counter() + icon('ChevronRight'), 'secondary full')}
          ${math ? control('mail', icon('Mail') + ' Sky Mail · Earn fuel' + icon('ChevronRight'), 'secondary full sky-reward') : ''}
        </div>
      </div>
      <div class="sky-right">
        <label for="sky-site">Deliver to</label>
        <div class="sky-choose">
          <span class="sky-flag"></span>
          <select id="sky-site">${sites.map((id) => '<option value="' + id + '">' + show(id) + (need(id) ? ' · ' + need(id) : '') + '</option>').join('')}</select>
        </div>
        <div class="sky-cargo"></div>
        <p class="sky-details" aria-live="polite"></p>
        ${control('fly', '', 'primary full')}
      </div></section>`,
    );
    const list = el('#sky-site');
    const announcement = el('.sky-report');
    const next = upgrades.find(([n]) => ship.ports.length < n);
    announcement.textContent =
      message ||
      (ship.trips ? 'Docked in ' + name(ship.station) + '. ' : 'One flight costs 1 fuel. ') +
        (next
          ? 'Visit ' + next[0] + ' different countries to unlock ' + next[1] + '.'
          : 'All upgrades unlocked.');
    let picked;
    function refreshSite() {
      list.value = site;
      el('.sky-flag').innerHTML = flag(site);
      cinema.hangar(el('.stage-view'), site);
      const manifests = cargo(s, ship, site, S);
      el('.sky-cargo').innerHTML = manifests
        .map((load) =>
          control(
            load.key,
            miniature(load.art) + '<b>' + load.label + '</b><small>' + html(load.value) + '</small>',
            'sky-package',
          ),
        )
        .join('');
      const launch = button('fly');
      function inspect(load) {
        picked = load;
        for (const m of manifests) button(m.key).setAttribute('aria-pressed', String(m.key === load.key));
        el('.sky-details').textContent = load.detail;
        launch.disabled = !load.ok || !ship.fuel;
        launch.innerHTML = icon('Send') + (ship.fuel ? 'Launch · 1 fuel' : 'Next fuel on day ' + ship.next);
      }
      for (const m of manifests) {
        const btn = button(m.key);
        btn.classList.toggle('inactive', !m.ok);
        btn.onclick = () => inspect(m);
      }
      const crisis = s.warnings.some((w) => w.target === site);
      inspect(
        (crisis && manifests[2].ok ? manifests[2] : manifests.find((o) => o.ok && o.best)) ??
          manifests.find((o) => o.ok) ??
          manifests[0],
      );
    }
    list.onchange = () => {
      site = Number(list.value);
      refreshSite();
    };
    button('log').onclick = passport;
    if (math) button('mail').onclick = post;
    button('fly').onclick = () => {
      if (!unlocked()) return;
      const message = deliver(s, ship, site, picked.key, S);
      if (!message) return;
      save();
      refresh();
      hangar(message);
      if (animate) cinema.play(delivery(site), true, message);
      else sound(710);
    };
    refreshSite();
  }

  function passport() {
    modal(
      'Aurora passport',
      `<section class="sky passport">
      <div class="sky-left">
        <div class="sky-cover"></div>
        <div class="ship-log">
          <h3>${icon('MapPinned')} ${counter()} · ${ship.trips} flights</h3>
          <p>Send Aurora to a new country to collect its stamp. Each upgrade lasts for this campaign.</p>
          ${control('back', icon('ArrowLeft') + ' Back to hangar', 'secondary full')}
        </div>
      </div>
      <div class="sky-right">
        <h3>Ship upgrades</h3>
        <div class="sky-perks">${upgrades
          .map(
            ([n, title, detail]) => `
          <div class="${ship.ports.length >= n ? 'earned' : ''}"><span>${ship.ports.length >= n ? icon('Check') : n}</span>
          <div><b>${title}</b><small>${detail}</small></div></div>`,
          )
          .join('')}
        </div>
        <div class="sky-stamps">${
          ship.ports
            .slice()
            .reverse()
            .map((id) => '<span title="' + show(id) + '">' + flag(id) + '<b>' + show(id) + '</b></span>')
            .join('') || '<small>Your first flight earns a stamp.</small>'
        }</div>
      </div></section>`,
    );
    button('back').onclick = () => hangar();
  }

  function post() {
    if (!math) return;
    const q = skyQuestion(ship, s.home, s.owners.length);
    const stop = q.route[q.leg],
      city = S.capital(s, stop);
    modal(
      'Sky Mail',
      `<section class="sky sky-mail">
      <div class="sky-left">
        <div class="sky-cover">${fuel()}</div>
        <div class="ship-log">
          <h3>${icon('Mail')} Mail route ${Math.floor(q.step / 3) + 1}</h3>
          <div class="mail-stops">${q.route
            .map(
              (id, i) =>
                '<div class="' +
                (i === q.leg ? 'here' : i < q.leg ? 'done' : '') +
                '">' +
                flag(id) +
                '<b>' +
                show(id) +
                '</b>' +
                (i < q.leg ? icon('CircleCheck') : '') +
                '</div>',
            )
            .join('')}</div>
          ${control('back', icon('ArrowLeft') + ' Back to hangar', 'secondary full')}
        </div>
      </div>
      <div class="sky-right">
        <div class="row between"><span class="eyebrow">Stop ${q.leg + 1} of 3</span>
        <select aria-label="Sky Mail difficulty"><option value="0">Scout</option><option value="1">Pilot</option><option value="2">Ace</option></select></div>
        <div class="air-letter">
          <div>${flag(stop)} To ${html(city.name)}</div>
          <p>${q.text}</p>
          <div class="row mail-answers">${q.values.map((value, i) => control('answer' + i, q.format(value))).join('')}</div>
        </div>
        <div class="mail-help">
          <span role="status">${ship.fuel >= capacity(ship) ? 'Your tank is full. Send mail for fun or fly first to make room.' : 'Solve all 3 to earn 1 fuel. Take as long as you like.'}</span>
          ${control('help', icon('CircleHelp') + ' Hint', 'textlink')}
        </div>
        ${control('next', '', 'primary full')}
      </div></section>`,
    );
    const level = el('.sky-mail select'),
      status = el('.mail-help span'),
      next = button('next');
    level.value = q.level;
    level.onchange = () => {
      ship.level = Number(level.value);
      save();
      post();
    };
    button('back').onclick = () => hangar();
    next.hidden = true;
    button('help').onclick = () => {
      status.textContent = q.hint;
    };
    q.values.forEach((answer, i) => {
      const btn = button('answer' + i);
      btn.onclick = () => {
        if (!next.hidden) return;
        if (answer !== q.answer) {
          btn.disabled = true;
          status.textContent = 'Try again. ' + q.hint;
          sound(261);
          return;
        }
        const result = earnStamp(ship, q, answer);
        if (!result) return;
        save();
        refresh();
        sound([523, 659, 784][q.leg]);
        level.disabled = true;
        button('help').hidden = true;
        el('.mail-stops .here').classList.add('done');
        el('.mail-stops .here').insertAdjacentHTML('beforeend', icon('CircleCheck'));
        el('.sky-mail .sky-fuel').outerHTML = fuel();
        btn.classList.add('right-answer');
        for (const b of el('.mail-answers').children) b.disabled = true;
        next.innerHTML = (result.finished ? 'Back to hangar' : 'Next stop') + icon('ArrowRight');
        next.hidden = false;
        next.onclick = () =>
          result.finished
            ? hangar(
                result.reward
                  ? 'Sky Mail delivered. Your crew earned 1 fuel!'
                  : 'Sky Mail delivered. Your tank was already full.',
              )
            : post();
        status.textContent =
          'Correct! Mail delivered to ' +
          city.name +
          '.' +
          (result.reward ? ' Earned 1 fuel!' : result.finished ? ' Route complete!' : '');
        next.focus({ preventScroll: true });
      };
    });
  }
  hangar();
}
