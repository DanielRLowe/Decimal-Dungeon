import * as T from 'three';
import { photoTools } from './photo.js';
import { battlefield } from './battlefield.js';
import { resultText, sum, types, previewScene } from './chronicle.mjs';
import { miniature } from './headquarters.js';

const S = AtlasStrategy;
const neutral = '#f5ebc6';
const accent = '#e7764d';
const countLabel = (n) => n + ' group' + (n === 1 ? '' : 's');
const mixed = [4, 2, 2, 0];
export const exercises = [
  ['Combined arms', mixed, [4, 1, 2, 0]],
  ['Sword duel', [1, 0, 0, 0], [1, 0, 0, 0]],
  ['Air chase', [0, 0, 2, 0], [0, 0, 2, 0]],
  ['Harbor defense', [2, 0, 1, 2], [2, 1, 1, 1]],
];
const blanks = [0, 0, 0, 0];

export function theater({ table, config, state, show, html, flag, icon, sound, name, canWatch }) {
  // One extra WebGL context shared between every destination card, the
  // hangar and cinema. Closing a panel releases its scene and halts RAF.
  let renderer,
    stage,
    stageKey,
    raf = 0,
    host = null,
    failed = false,
    take = 0,
    film = null;
  const nation = (id) => DungeonCampaign.NATIONS[id];
  const colorsFor = (r) => {
    const banner = (id) => {
      const n = nation(id);
      return n?.flag || (n && AtlasArt.flags[n.iso2]);
    };
    const home = state()?.home ?? r.country;
    const other = state()?.factions[r.owner]?.home ?? r.country;
    return [banner(home), r.drill || r.kind === 'reclaim' ? null : banner(other)];
  };
  const team = (r) => [
    state()?.factions[0].color ?? '#e6ab41',
    r.drill || r.kind === 'reclaim' ? accent : (state().factions[r.owner]?.color ?? neutral),
  ];
  function stop() {
    cancelAnimationFrame(raf);
    stage?.dispose();
    stage = null;
    stageKey = '';
    host = null;
    renderer?.domElement.remove();
  }
  function fallback(el, r) {
    const sprite = (counts) =>
      miniature(
        types[
          Math.max(
            0,
            counts.findIndex((n) => n),
          )
        ],
      );
    const flight = r.kind === 'flight';
    const lead = flight ? miniature('aurora') : sum(r.us) ? sprite(r.us) : miniature('villa');
    const second = sum(r.them) ? sprite(r.them) : miniature(r.water ? 'beacon' : 'mill');
    el.innerHTML =
      '<div class="stage-paper">' + lead + '<span>' + flag(r.country) + '</span>' + second + '</div>';
  }
  function mount(el, r, control = null) {
    const id = ++take;
    host = el;
    el._record = r;
    if (!control) el.addEventListener('restore-stage', () => mount(el, el._record), { once: true });
    cancelAnimationFrame(raf);
    const prefs = config();
    const key = [r.country, r.kind, r.water, r.preview, r.won, ...team(r), prefs.quality].join('/');
    if (stageKey !== key) {
      stage?.dispose();
      stage = null;
      stageKey = key;
    }
    const models = table();
    let started = false;
    let last = 0,
      t = 0;
    const staticScene = !control && !prefs.motion;
    function draw(now) {
      if (id !== take) return;
      if (!el.isConnected || !el.closest('dialog')?.open) {
        stop();
        return;
      }
      const delta = last ? Math.min(0.125, (now - last) / 1000) : 0;
      if (document.hidden) {
        last = 0;
        raf = requestAnimationFrame(draw);
        return;
      }
      const hz = prefs.quality === 'low' ? 20 : !control ? 24 : prefs.quality === 'high' ? 60 : 36;
      if (last && delta < 1 / hz - 0.001) {
        raf = requestAnimationFrame(draw);
        return;
      }
      last = now;
      if (control && !control.advance(delta)) {
        return;
      }
      const still = staticScene || control?.paused;
      const width = el.clientWidth,
        height = el.clientHeight;
      if (
        !width ||
        !height ||
        (started && still && !control?.dirty && width === el.width && height === el.height)
      ) {
        raf = requestAnimationFrame(draw);
        return;
      }
      if (!still) t += delta;
      if (control) control.dirty = false;
      if (!failed && models?.models?.getObjectByName('aurora')) {
        try {
          if (!renderer) {
            renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power', alpha: false });
            renderer.shadowMap.type = T.PCFSoftShadowMap;
            renderer.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              failed = true;
              stage?.dispose();
              stage = null;
              if (host && host._record) fallback(host, host._record);
            });
            renderer.domElement.addEventListener('webglcontextrestored', () => {
              failed = false;
            });
          }
          renderer.shadowMap.enabled = prefs.quality !== 'low';
          if (renderer.domElement.parentElement !== el) el.replaceChildren(renderer.domElement);
          if (!stage) stage = battlefield(models, nation(r.country), r, team(r), prefs.quality, colorsFor(r));
          else if (!started) stage.setCast(r);
          const cap = prefs.quality === 'high' ? 2 : prefs.quality === 'low' ? 0.84 : 1.28;
          const dpr = Math.min(
            window.devicePixelRatio,
            cap,
            Math.sqrt((control ? 1880000 : 390000) / (width * height)),
          );
          const w = Math.round(width * dpr),
            h = Math.round(height * dpr);
          if (w !== renderer.domElement.width || h !== renderer.domElement.height)
            renderer.setSize(w, h, false);
          stage.draw(
            renderer,
            width / height,
            control ? control.seconds : t,
            control?.fraction ?? 0,
            control?.angle ?? 0,
            control?.lens,
          );
          if (control?.snapshot) {
            const save = control.snapshot;
            control.snapshot = null;
            renderer.domElement.toBlob(save, 'image/png');
          }
        } catch (e) {
          console.warn('Illustrated scene used', e);
          failed = true;
          fallback(el, r);
        }
      } else if (!started) fallback(el, r);
      el.width = width;
      el.height = height;
      started = true;
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
  }
  const preview = (el, country, plan) => {
    const r = previewScene(state(), country, plan, S);
    el.removeAttribute('aria-hidden');
    const note = sum(r.them) ? sum(r.us) + ' vs ' + sum(r.them) : countLabel(sum(r.us));
    const view = el.firstElementChild;
    if (
      stage &&
      view &&
      host === view &&
      view._record?.country === country &&
      view._record.water === r.water &&
      view._record.kind === r.kind
    ) {
      view._record = r;
      stage.setCast(r);
      view.width = 0; // Redraw a still preview too, even with Animation off.
      el.querySelector('.stage-badge span').textContent = note;
      return;
    }
    el.innerHTML =
      '<div class="stage-view" aria-hidden="true"></div><div class="stage-badge">' +
      icon('Users') +
      '<span>' +
      note +
      '</span></div>' +
      '<button type="button" class="drill-btn" title="Try a practice battle. No cost or losses.">' +
      icon('Swords') +
      ' Practice battle</button>';
    el.querySelector('button').onclick = () => drill(country, el.firstElementChild._record);
    mount(el.firstElementChild, r);
  };
  function hangar(el, country) {
    const data = {
      country,
      kind: 'flight',
      owner: -1,
      water: false,
      us: blanks,
      them: blanks,
      preview: true,
    };
    mount(el, data);
  }
  function drill(country, group = null, match = 0) {
    if (!canWatch()) return;
    const us = group && sum(group.us) ? group.us : mixed;
    const them = group && sum(group.them) ? group.them : [4, 1, 2, us[3] ? 1 : 0];
    const matches = group && sum(group.us) ? [['Your selection', us, them], ...exercises] : exercises;
    play(
      practice(
        { day: state()?.day ?? 1, country, owner: -1, drill: true, matches, lost: 0, enemyLost: 0 },
        match,
        group?.water,
      ),
    );
  }
  function practice(r, match, sea = false) {
    if (!r.matches[match]) match = 0;
    const [title, us, them] = r.matches[match];
    return {
      ...r,
      match,
      us,
      them,
      won: sum(us) >= sum(them),
      water: !!(us[3] || them[3] || sea),
      kind: title === 'Harbor defense' ? 'defense' : 'attack',
    };
  }
  function play(r, auto = false, detail = '') {
    if (!r || film?.open) return;
    const after = host;
    const fight = sum(r.them) > 0 && sum(r.us) > 0;
    const flying = r.kind === 'flight';
    const role = r.drill
      ? 'Training exercise'
      : flying
        ? 'Skyship Aurora'
        : r.kind === 'defense'
          ? 'Defense'
          : r.kind === 'reclaim'
            ? 'Reclaim'
            : r.owner < 0
              ? 'Expedition'
              : 'Battle';
    const outcome = r.drill ? 'Drill complete' : flying ? 'Delivery made' : resultText(r);
    const rival = r.drill
      ? 'Practice team'
      : r.kind === 'reclaim'
        ? 'Rebels'
        : html(state().factions[r.owner]?.name ?? 'Independent');
    const title = role + (state() ? ' · Day ' + r.day : '');
    const cue = (type) => sound(type);
    const names = types.map((k) => S.TROOPS[k].name);
    const breakdown = (counts) => counts.flatMap((n, i) => (n ? [n + ' ' + names[i]] : [])).join(' · ');
    const line = (side, counts, loss) =>
      '<div class="film-side" title="' +
      html(breakdown(counts)) +
      '"><b>' +
      side +
      '</b><span>' +
      countLabel(sum(counts)) +
      (loss ? ' · ' + loss + ' lost' : '') +
      '</span></div>';
    const sentence =
      detail ||
      (r.drill
        ? 'Practice only · No costs or losses'
        : r.kind === 'defense'
          ? r.won
            ? 'Your guards held the border.'
            : 'Send troops to win it back.'
          : r.kind === 'reclaim'
            ? 'Happiness restored to 50%.'
            : r.won
              ? sum(r.them)
                ? 'Your flag flies over ' + name(r.country) + '.'
                : 'Part of your empire.'
              : 'Your survivors returned home.');
    const button = (cmd, label, art, text = '') =>
      '<button type="button" class="secondary" title="' +
      label +
      '" aria-label="' +
      label +
      '" data-film="' +
      cmd +
      '">' +
      icon(art) +
      text +
      '</button>';
    const modal = document.createElement('dialog');
    film = modal;
    modal.id = 'cinema';
    modal.setAttribute('aria-label', role + ' in ' + name(r.country));
    modal.innerHTML = `
      <div class="film-top">
        ${flag(r.country)}<div class="film-name"><small>${title}</small><h2>${show(r.country)}</h2></div>
        ${r.drill ? '<select aria-label="Practice matchup">' + r.matches.map(([title], i) => '<option value="' + i + '" ' + ((r.match ?? 0) === i ? 'selected' : '') + '>' + title + '</option>').join('') + '</select>' : ''}
        ${button('camera', 'Switch camera', 'Focus', '<span>Camera</span>')}
        ${button('slow', 'Slow motion', 'Timer', '<span>½ speed</span>')}
        ${button('exit', 'Close', 'X')}
      </div>
      <div class="film-screen"><div class="stage-view" aria-hidden="true"></div>
        <div class="film-title" hidden>${icon(r.drill ? 'Swords' : flying ? 'PackageCheck' : r.won ? 'Crown' : 'Flag')}<h2>${outcome}</h2></div>
      </div>
      <div class="photo-gear">
        ${button('reset', 'Reset photo view', 'RotateCcw', 'Reset')}
        <span class="photo-tip" aria-live="polite"></span>
        ${button('snapshot', 'Save picture', 'Download', 'Save picture')}
        ${button('back', 'Back to replay', 'ArrowLeft', 'Back')}
      </div>
      <div class="film-control">
        ${button('pause', 'Pause replay', 'Pause')}
        ${button('restart', 'Watch again', 'Rewind')}
        <input type="range" min="0" max="1000" step="1" value="0" aria-label="Replay position">
        ${button('photo', 'Photo mode', 'Camera', '<span>Photo</span>')}
        <button class="primary" type="button" data-film="continue">${auto ? 'Continue' : 'Done'}${icon('ArrowRight')}</button>
      </div>
      <div class="film-bottom${flying ? ' is-delivery' : ''}">
        ${flying ? '' : line('Your team', r.us, r.lost)}
        <div class="film-description">${html(sentence)}</div>
        ${flying ? '' : line(rival, r.them, r.enemyLost)}
      </div>`;
    document.getElementById('game').append(modal);
    const el = (s) => modal.querySelector(s);
    const slider = el('input'),
      banner = el('.film-title');
    const duration = fight ? 6.7 : flying ? 4.1 : r.owner > 0 ? 4.45 : 3.65;
    const effects = [[0, 'start']];
    if (!config().motion) auto = false;
    if (r.us[2] || r.them[2] || flying) effects.push([0.095, 'pass']);
    if (fight) {
      if (r.us[0] || r.them[0]) effects.push([0.143, 'pop'], [0.25, 'pop']);
      if (r.us[2] || r.them[2]) effects.push([0.187, 'launch'], [0.34, 'hit']);
      if (r.us[1] || r.them[1] || r.us[3] || r.them[3]) effects.push([0.225, 'hit'], [0.32, 'hit']);
      if (r.us[0] && r.them[0]) effects.push([0.377, 'clink'], [0.471, 'clink'], [0.565, 'clink']);
    }
    effects.push([0.69, flying ? 'arrival' : r.won ? 'win' : 'loss']);
    const toggle = (on) => {
      control.paused = on;
      const b = el('[data-film=pause]');
      b.innerHTML = icon(on ? 'Play' : 'Pause');
      b.title = on ? 'Play replay' : 'Pause replay';
      b.setAttribute('aria-label', b.title);
    };
    let lastResult = null;
    function seek(n) {
      control.seconds = n * duration;
      control.fraction = n;
      control.dirty = true;
      banner.hidden = n < 0.709;
      if (!r.drill && !flying && lastResult !== !banner.hidden) {
        lastResult = !banner.hidden;
        el('.film-description').textContent = lastResult
          ? sentence
          : fight
            ? 'Your team on the left · ' + (r.kind === 'defense' ? 'Hold the border' : 'Reach the flag')
            : role + ' · ' + name(r.country);
        for (const [i, node] of [...modal.querySelectorAll('.film-side span')].entries()) {
          const loss = i ? r.enemyLost : r.lost;
          node.textContent =
            countLabel(sum(i ? r.them : r.us)) + (lastResult && loss ? ' · ' + loss + ' lost' : '');
        }
      }
      slider.value = n * 1000;
      slider.style.setProperty('--progress', n * 100 + '%');
    }
    const control = {
      paused: false,
      seconds: 0,
      fraction: 0,
      slow: false,
      angle: 0,
      dirty: true,
      advance(delta) {
        if (this.paused || !delta) return true;
        const from = this.fraction;
        const p = Math.min(1, from + (delta * (this.slow ? 0.5 : 1)) / duration);
        for (const [start, sfx] of effects) if (start >= from && start < p) cue(sfx);
        seek(p);
        if (p >= 1) {
          if (auto) {
            modal.close();
            return false;
          }
          toggle(true);
        }
        return true;
      },
    };
    const tools = photoTools(modal, control, config, () => toggle(true), r.day);
    function act(cmd) {
      if (cmd === 'exit' || cmd === 'continue') {
        modal.close();
        return;
      }
      auto = false;
      if (Object.hasOwn(tools, cmd)) return tools[cmd]();
      if (cmd === 'pause') {
        if (control.fraction >= 1) seek(0);
        toggle(!control.paused);
      }
      if (cmd === 'restart') {
        seek(0);
        toggle(false);
      }
      if (cmd === 'slow') {
        control.slow = !control.slow;
        el('[data-film=slow]').setAttribute('aria-pressed', String(control.slow));
      }
      if (cmd === 'camera') {
        control.angle = (control.angle + 1) % 3;
        el('[data-film=camera] span').textContent = ['Camera', 'Above', 'Close-up'][control.angle];
        control.dirty = true;
      }
    }
    slider.oninput = () => {
      auto = false;
      toggle(true);
      seek(Number(slider.value) / 1000);
    };
    modal.onclick = (e) => {
      const btn = e.target.closest('[data-film]');
      if (btn) act(btn.dataset.film);
    };
    modal.onkeydown = (e) => {
      if (e.key === ' ' && e.target === slider) {
        e.preventDefault();
        act('pause');
      }
    };
    let next = null;
    if (r.drill)
      el('select').onchange = (e) => {
        const match = Number(e.target.value);
        next = practice(r, match);
        modal.close();
      };
    modal.onclose = () => {
      stop();
      modal.remove();
      film = null;
      if (next) {
        host = after;
        play(next);
      } else if (after?.isConnected && after.closest('dialog')?.open)
        after.dispatchEvent(new Event('restore-stage'));
    };
    seek(0);
    if (!config().motion) {
      seek(1);
      toggle(true);
    }
    modal.showModal();
    el('[data-film=continue]').focus();
    mount(el('.stage-view'), r, control);
  }
  return { play, preview, drill, hangar, stop };
}
