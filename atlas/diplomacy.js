// Each reveal becomes the next starting card. Draw among the other nine
// ranks with equal probability so the visible number line matches the odds.
const DURATION = 30000;
const REVEAL = 800;
const GOAL = 3;

function randomSource(seed) {
  let state = seed >>> 0;
  return (limit) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * limit);
  };
}

export function createMatch(seed) {
  const roll = randomSource(seed);
  const state = {
    phase: 'waiting',
    rank: 1 + roll(10),
    next: null,
    player: 0,
    governor: 0,
    remaining: DURATION,
    correct: false,
    result: null,
  };
  let revealLeft = 0;
  function complete(boost, summary) {
    state.result = { boost, summary };
    state.phase = 'finished';
  }
  function choose(call) {
    if (state.phase !== 'waiting' && state.phase !== 'ready') return false;
    if (call !== 'higher' && call !== 'lower') return false;
    if ((call === 'higher' && state.rank === 10) || (call === 'lower' && state.rank === 1)) return false;
    const n = 1 + roll(9);
    state.next = n >= state.rank ? n + 1 : n;
    state.correct = call === 'higher' ? state.next > state.rank : state.next < state.rank;
    if (state.correct) state.player++;
    else state.governor++;
    revealLeft = REVEAL;
    state.phase = 'reveal';
    return true;
  }
  function tick(ms) {
    if (!Number.isFinite(ms) || ms <= 0 || state.phase === 'waiting' || state.phase === 'finished') return;
    if (state.phase === 'reveal') {
      const consumed = Math.min(ms, revealLeft);
      ms -= consumed;
      revealLeft -= consumed;
      // A decisive card counts even if the player picked it at the last instant.
      if (state.player === GOAL || state.governor === GOAL) {
        if (!revealLeft) {
          if (state.player === GOAL) complete(20, 'You beat the governor 3–' + state.governor + '!');
          else complete(0, 'The governor won 3–' + state.player + '.');
        }
        return;
      }
      state.remaining = Math.max(0, state.remaining - consumed);
      if (revealLeft) return;
      state.rank = state.next;
      state.next = null;
      state.phase = 'ready';
    }
    state.remaining = Math.max(0, state.remaining - ms);
    if (!state.remaining) complete(0, 'Time ran out before you won three rounds.');
  }
  return { state, choose, tick };
}

// A fictional host, stable across visits. The flag identifies the country.
// The portrait styles vary independently of geography and the game seed.
export function governorPortrait(code) {
  let hash = 2166136261;
  for (const c of code) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  const roll = randomSource(hash);
  const pick = (a) => a[roll(a.length)];
  const skin = pick(['#ffcf9e', '#b66e46', '#f0a974', '#97553a', '#d38d57', '#f6b593', '#8b513c']);
  const hair = pick(['#422639', '#462444', '#6d3428', '#222139', '#83423d', '#292c49', '#423136', '#95602a']);
  const coat = pick(['#803577', '#314c94', '#247478', '#a53e51', '#4f3c89', '#244d75']);
  const sky = pick(['#ffb96b', '#63ccc1', '#cfb0ff', '#8dc8f9', '#fb9e97']);
  const glasses = roll(3) === 0;
  const style = roll(5);
  const fringe = [
    'M25 51Q19 12 58 11Q105 10 94 55L85 36Q51 50 35 32L30 51Z',
    'M24 56Q19 16 46 16Q53 1 72 12Q113 18 91 56L86 44L80 31Q65 47 35 39L30 56Z',
    'M24 55Q18 16 42 16Q66 1 89 19Q101 22 94 55L84 36Q71 38 60 27Q50 40 35 37L29 56Z',
    'M23 54Q15 31 27 30Q24 15 38 17Q49 5 57 13Q68 1 78 14Q96 11 94 28Q105 29 96 54L88 44Q80 45 78 36Q63 41 58 33Q41 44 38 37L30 54Z',
    'M24 58Q16 15 47 16Q79 0 91 22Q104 44 93 57L86 46Q74 39 69 28Q64 41 35 46L30 57Z',
  ];
  return `<svg viewBox="0 0 120 120" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <path fill="${sky}" d="M0 0h120v120H0z"/>
    <circle cx="103" cy="36" r="18" fill="#fff7cd" opacity=".67"/>
    <path fill="#354364" opacity=".3" d="M0 50h11v20h5V57l6-8 6 8v7h66v5h4V51l5-7 5 7v13h5V35h7v85H0z"/>
    <g fill="${hair}">
      <ellipse cx="60" cy="46" rx="36" ry="34"/>
      ${style === 4 ? '<path d="M24 46Q12 73 25 99H96Q104 77 95 49Z"/>' : ''}
    </g>
    <path fill="${coat}" d="M5 120Q6 95 42 89H78Q114 95 115 120Z"/>
    <path fill="#ffffff" d="M40 91L46 87H74L80 91L60 126Z"/>
    <path fill="${skin}" d="M48 79H72V90L60 99L48 90Z"/>
    <path fill="#ffbf50" d="M60 98L65 103L62 108L66 120H54L58 108L55 103Z"/>
    <path fill="#1d163b" opacity=".35" d="M40 90L56 120H50L33 106L37 102L29 101ZM80 90L64 120H70L87 106L83 102L91 101Z"/>
    <circle fill="#ffd77a" cx="82" cy="105" r="5"/><circle fill="#fffecc" cx="82" cy="105" r="2.8"/>
    <g fill="${skin}">
      <circle cx="28" cy="59" r="8"/><circle cx="92" cy="59" r="8"/>
      <path d="M28 45Q29 19 60 19Q91 19 92 45L90 65Q87 88 60 90Q33 88 30 65Z"/>
    </g>
    <path d="${fringe[style]}" fill="${hair}"/>
    <g fill="none" stroke="${hair}" stroke-width="3.3" stroke-linecap="round">
      <path d="M38 51Q44 47 49 50M71 50Q76 47 82 51"/>
    </g>
    ${[45, 75].map((x) => `<ellipse cx="${x}" cy="59" rx="3.7" ry="5" fill="#261931"/><circle fill="#fff" cx="${x + 1}" cy="57.3" r="1.45"/>`).join('')}
    <path fill="none" stroke="#7c382b" stroke-opacity=".58" stroke-width="2.5" stroke-linecap="round" d="M60 60L57 65Q58 67 62 66"/>
    <ellipse cx="39" cy="68" rx="6.4" ry="3.5" fill="#f06267" opacity=".48"/>
    <ellipse cx="81" cy="68" rx="6.4" ry="3.5" fill="#f06267" opacity=".48"/>
    <path fill="#793336" d="M48 71Q60 75 72 71Q61 91 48 71Z"/>
    <path fill="#fff7ee" d="M50 72Q60 74 70 72Q60 80 50 72Z"/>
    ${glasses ? '<g fill="none" stroke="#27304d" stroke-width="2.6"><circle cx="44" cy="59" r="10.5"/><circle cx="76" cy="59" r="10.5"/><path d="M54 57Q60 54 66 57M33 57L27 55M87 57L93 55"/></g>' : ''}
  </svg>`;
}

const star =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.3L15.3 8.2L23 9.2L17.4 14.5L18.7 22L12 18.4L5.3 22L6.6 14.5L1 9.2L8.7 8.2Z" fill="currentColor"/></svg>';
function card(rank) {
  if (rank == null) return '<div class="dc-back"><span>?</span></div>';
  return `<div class="dc-front"><i>${star}</i><b>${rank}</b><i>${star}</i></div>`;
}
function scoreboard(who, label) {
  return `<div class="dc-score dc-${who}"><b>${label}</b><div class="dc-stars">${star.repeat(GOAL)}</div></div>`;
}

export function mount(root, { finish, sound = () => {}, motion, country, flag, code, seed }) {
  const { state, choose, tick } = createMatch(seed);
  const find = (selector) => root.querySelector(selector);
  const calls = ['lower', 'higher'];
  root.classList.toggle('dc-motion', !!motion);
  root.innerHTML = `
    <div class="dc-host">
      <div class="dc-portrait">${governorPortrait(code || country)}${flag}</div>
      <div class="dc-intro">
        <small>Governor of <span class="dc-location"></span></small>
        <b>“Can you win three rounds before I do?”</b>
      </div>
      <div class="dc-clock" role="timer" aria-label="Time remaining">30s</div>
    </div>
    <div class="dc-table">
      ${scoreboard('you', 'You')}
      <div class="dc-cards">
        <div class="dc-face"></div>
        <div class="dc-next"></div>
      </div>
      ${scoreboard('opponent', 'Governor')}
      <div class="dc-message" role="status" aria-atomic="true"></div>
    </div>
    <div class="dc-line" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<span>${i + 1}</span>`).join('')}</div>
    <div class="dc-buttons">
      <button type="button" data-call="lower" aria-keyshortcuts="ArrowDown ArrowLeft"><span>↓</span> Lower</button>
      <button type="button" data-call="higher" aria-keyshortcuts="ArrowUp ArrowRight"><span>↑</span> Higher</button>
    </div>
    <div class="dc-footer">Win for <b>+20% happiness</b> and get your 5 points back. Losing or leaving costs 5 points.</div>`;
  find('.dc-location').textContent = country;
  const face = find('.dc-face'),
    next = find('.dc-next'),
    clock = find('.dc-clock');
  const buttons = [...root.querySelectorAll('[data-call]')];
  const line = [...root.querySelectorAll('.dc-line span')];
  const message = find('.dc-message');
  let last = null,
    timer = null,
    closed = false;
  function render() {
    const { phase, rank, player, governor, correct } = state;
    const reveal = phase === 'reveal';
    root.dataset.phase = phase;
    if (reveal) root.dataset.winner = correct ? 'player' : 'governor';
    else delete root.dataset.winner;
    face.innerHTML = card(rank);
    face.dataset.rank = rank;
    next.innerHTML = card(state.next);
    for (const [selector, label, score] of [
      ['.dc-you', 'You', player],
      ['.dc-opponent', 'Governor', governor],
    ]) {
      const section = find(selector);
      section.setAttribute('aria-label', label + ' ' + score + ' of 3');
      [...section.querySelectorAll('svg')].forEach((mark, i) => mark.classList.toggle('dc-won', i < score));
    }
    line.forEach((tile, i) => {
      tile.dataset.side = rank === i + 1 ? 'current' : i + 1 < rank ? 'lower' : 'higher';
    });
    for (const button of buttons) {
      const direction = button.dataset.call;
      const chances = direction === 'lower' ? rank - 1 : 10 - rank;
      button.setAttribute('aria-disabled', String(reveal || !chances));
      button.title = chances
        ? `${chances} of 9 possible cards go ${direction}. Tap or use the arrow keys.`
        : 'No card can go that way.';
    }
    message.textContent = reveal
      ? (correct ? 'You got it! ' : 'Governor scores! ') +
        state.next +
        (state.next > rank ? ' is higher than ' : ' is lower than ') +
        rank +
        '.'
      : phase === 'waiting'
        ? 'Higher or lower than ' + rank + '? No ties. Pick to start!'
        : 'Will the next card be higher or lower than ' + rank + '?';
  }
  function cleanup() {
    closed = true;
    clearInterval(timer);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisibility);
  }
  function update() {
    if (closed) return;
    const phase = state.phase;
    const now = performance.now();
    if (last != null) tick(now - last);
    last = now;
    const seconds = Math.ceil(state.remaining / 1000);
    if (clock.textContent !== seconds + 's') clock.textContent = seconds + 's';
    clock.classList.toggle('dc-urgent', seconds <= 8);
    clock.style.setProperty('--dc-left', (state.remaining / DURATION) * 360 + 'deg');
    if (state.result) {
      cleanup();
      sound(state.result.boost ? 880 : 260);
      finish(state.result);
    } else if (phase !== state.phase) render();
  }
  function onVisibility() {
    if (document.hidden) {
      if (last != null) update();
      last = null;
    } else if (state.phase !== 'waiting') last = performance.now();
  }
  function submit(call) {
    if (closed || document.hidden) return;
    update();
    if (closed || !choose(call)) return;
    if (timer == null)
      timer = setInterval(() => {
        if (!document.hidden) update();
      }, 75);
    sound(state.correct ? 590 + state.player * 65 : 220);
    render();
  }
  function onClick(event) {
    const button = event.target.closest('[data-call]');
    if (button) submit(button.dataset.call);
  }
  function onKey(event) {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.isComposing ||
      !root.isConnected ||
      root.closest('dialog')?.open === false
    )
      return;
    const pick = ['ArrowLeft', 'ArrowDown'].includes(event.key)
      ? calls[0]
      : ['ArrowRight', 'ArrowUp'].includes(event.key)
        ? calls[1]
        : null;
    if (pick) {
      event.preventDefault();
      if (!event.repeat) submit(pick);
    }
  }
  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);
  render();
  return cleanup;
}
