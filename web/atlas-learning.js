/* Atlas Command's local Grade 5 journal. The world owns an operation's ID.
   A briefing can be retried with that ID after a crash without grading twice. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const lessons = node ? require('./lessons.js') : root.DungeonLessons;
  const key = 'atlas-command.learning.v1',
    legacyKey = 'decimal-dungeon.adventure.v1';
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const level = (n) => lessons.levels[n - 1];
  const positive = (n) => Number.isSafeInteger(n) && n >= 0;
  const object = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const fresh = () => ({
    version: 1,
    history: [],
    pin: null,
    settings: { mode: 'guided', lessonId: null, difficulty: null },
    briefing: null,
    practice: null,
  });

  function validPin(pin) {
    return (
      pin === null ||
      (object(pin) &&
        Array.isArray(pin.salt) &&
        pin.salt.length === 16 &&
        pin.salt.every((n) => positive(n) && n <= 255) &&
        typeof pin.hash === 'string' &&
        /^[a-f0-9]{64}$/.test(pin.hash))
    );
  }
  function validSkill(q) {
    return object(q) && lessons.has(q.lessonId) && [1, 2, 3].includes(q.difficulty);
  }
  // No imported prompt, model or answer is passed to either interactive board.
  // A seed reproduces the same exercise and the board checks the saved steps.
  function validQuestion(q) {
    if (q === null) return true;
    if (!validSkill(q) || !positive(q.index) || !positive(q.seed) || typeof q.reason !== 'string') return false;
    const d = q.draft;
    if (d === null) return true;
    if (!object(d) || !positive(d.hints)) return false;
    if (lessons.get(q.lessonId).world === undefined) {
      return (
        Array.isArray(d.verified) &&
        d.verified.every((v) => typeof v === 'string') &&
        positive(d.errors) &&
        typeof d.value === 'string' &&
        typeof d.identity === 'string'
      );
    }
    // These fields also appear in the decimal board's HTML and CSS attributes.
    const stages = ['align', 'zeros', 'columns', 'subtotal', 'answer', 'estimate', 'pair'];
    const pair = (v) => Array.isArray(v) && v.length <= 2 && v.every((i) => [0, 1, 2].includes(i));
    return (
      stages.includes(d.stage) &&
      positive(d.pos) &&
      [1, 2].includes(d.activeRow) &&
      Array.isArray(d.shifts) &&
      d.shifts.every((x) => [-1, 0, 1].includes(x)) &&
      object(d.steps) &&
      object(d.errors) &&
      object(d.stepHints) &&
      object(d.zeros) &&
      typeof d.final === 'string' &&
      (q.lessonId !== 'decimal-pairs'
        ? !['pair', 'subtotal'].includes(d.stage)
        : [0, 1, 2].includes(d.pairLeg) &&
          (d.resumeStage === null || stages.includes(d.resumeStage)) &&
          pair(d.pair) &&
          pair(d.activePair) &&
          typeof d.subtotal === 'string')
    );
  }
  function valid(s) {
    return (
      object(s) &&
      s.version === 1 &&
      validPin(s.pin) &&
      object(s.settings) &&
      ['guided', 'standard', 'challenge'].includes(s.settings.mode) &&
      (s.settings.lessonId === null || lessons.has(s.settings.lessonId)) &&
      [null, 1, 2, 3].includes(s.settings.difficulty) &&
      validQuestion(s.briefing) &&
      validQuestion(s.practice) &&
      Array.isArray(s.history) &&
      s.history.every(
        (e) =>
          validSkill(e) &&
          positive(e.at) &&
          positive(e.roundId) &&
          typeof e.independent === 'boolean' &&
          positive(e.hints) &&
          positive(e.retries) &&
          typeof e.prompt === 'string' &&
          typeof e.answer === 'string' &&
          (e.operationId === null || typeof e.operationId === 'string') &&
          (e.work === undefined ||
            (Array.isArray(e.work) &&
              e.work.every((w) => object(w) && typeof w.prompt === 'string' && typeof w.answer === 'string'))),
      )
    );
  }
  function describe(problem) {
    return (
      problem?.prompt ||
      [problem?.a, problem?.b, problem?.c].filter((x) => x != null).join(problem?.op === '-' ? ' − ' : ' + ')
    );
  }
  function resultRecord(q, problem, result) {
    const retries = Object.values(result.errors || {})
      .filter(positive)
      .reduce((a, b) => a + b, 0);
    return {
      lessonId: q.lessonId,
      difficulty: q.difficulty,
      prompt: describe(problem),
      answer: String(result.answer ?? ''),
      hints: result.hints || 0,
      retries,
      independent: result.independent === true && !result.hints && !retries,
      ...(Array.isArray(result.work)
        ? { work: result.work.map((w) => ({ prompt: String(w.prompt), answer: String(w.answer) })) }
        : {}),
      ...(result.paper ? { paper: result.paper } : {}),
    };
  }
  function importLegacy(s, data) {
    if (
      !object(data) ||
      data.version !== 1 ||
      !Array.isArray(data.lessonBook?.runs) ||
      !validPin(data.pin ?? null)
    )
      throw Error('Invalid Decimal Dungeon record.');
    const out = copy(s);
    const seen = new Set(out.history.filter((e) => e.legacy).map((e) => e.roundId + '/' + e.at));
    for (const run of data.lessonBook.runs) {
      if (!Array.isArray(run?.history)) throw Error('Invalid lesson history.');
      for (const e of run.history) {
        const id = e.roundId + '/' + e.at;
        if (seen.has(id)) continue;
        const q = { lessonId: lessons.topicOf(e)?.id, difficulty: e.difficulty || e.problem?.level || 1 };
        out.history.push({
          ...resultRecord(q, e.problem, e),
          legacy: true,
          at: e.at,
          roundId: e.roundId,
          operationId: null,
        });
        seen.add(id);
      }
    }
    out.history.sort((a, b) => a.at - b.at || a.roundId - b.roundId);
    out.pin ??= data.pin ?? null;
    if (['guided', 'standard', 'challenge'].includes(data.settings?.mode))
      out.settings.mode = data.settings.mode;
    if (!valid(out)) throw Error('Invalid learning record.');
    return out;
  }

  function progress(s) {
    return lessons.tracker([{ history: s.history }]);
  }
  function levelFor(entries) {
    let difficulty = 2,
      run = 0,
      prior = 0;
    for (const e of entries) {
      if (e.difficulty !== prior) run = 0;
      prior = e.difficulty;
      run = e.independent ? Math.max(run, 0) + 1 : Math.min(run, 0) - 1;
      difficulty = prior;
      if (Math.abs(run) >= 2) {
        difficulty = Math.min(3, Math.max(1, prior + Math.sign(run)));
        run = 0;
      }
    }
    let reason = 'Start a new skill at Core.';
    if (entries.length) {
      reason = 'Keep practicing at ' + level(difficulty) + ' to build confidence.';
      if (difficulty > prior) reason = 'Two independent solutions earned a harder problem.';
      if (difficulty < prior) reason = 'After two problems with help, try an easier one.';
    }
    return { difficulty, reason };
  }
  function suggestion(s) {
    if (s.briefing) {
      const { lessonId, difficulty } = s.briefing;
      return {
        lessonId,
        difficulty,
        title: lessons.get(lessonId).title,
        reason: 'Continue the unfinished briefing. ' + s.briefing.reason,
      };
    }
    const { settings, history } = s;
    const mastered = progress(s).lessons.filter((e) => e.mastered);
    const operationCount = history.filter((e) => e.operationId !== null).length;
    let lessonId = settings.lessonId,
      context = '';
    if (lessonId) context = 'A parent chose this topic. ';
    else if (mastered.length === lessons.list.length || (mastered.length && (operationCount + 1) % 5 === 0)) {
      // Age eventually outweighs two assisted answers, so all skills return.
      let greatest = -1;
      for (const skill of mastered) {
        const i = history.findLastIndex((e) => e.lessonId === skill.lessonId);
        const missed = history
          .filter((e) => e.lessonId === skill.lessonId)
          .slice(-2)
          .filter((e) => !e.independent).length;
        const priority = history.length - i + missed * 5;
        if (priority > greatest) {
          greatest = priority;
          lessonId = skill.lessonId;
        }
      }
      context = 'Review a mastered skill based on time away and recent help. ';
    } else lessonId = lessons.campaignPractice([{ history }]).lessonId;
    const performance = levelFor(history.filter((e) => e.lessonId === lessonId));
    return {
      lessonId,
      title: lessons.get(lessonId).title,
      difficulty: settings.difficulty || performance.difficulty,
      reason: context + (settings.difficulty ? 'A parent chose this difficulty.' : performance.reason),
    };
  }
  function exercise({ lessonId, difficulty, index, seed }) {
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    return lessons.make(lessonId, difficulty, index, random);
  }
  function question(s, choice) {
    const past = s.history.filter((e) => e.lessonId === choice.lessonId);
    const q = {
      lessonId: choice.lessonId,
      difficulty: choice.difficulty,
      reason: choice.reason || 'Practice',
      index: past.length,
      seed: Math.floor(Math.random() * 4294967296),
      draft: null,
    };
    const avoid = new Set(past.slice(-3).map((e) => e.prompt));
    for (const pending of [s.briefing, s.practice]) {
      if (pending?.lessonId === choice.lessonId) avoid.add(describe(exercise(pending)));
    }
    for (let tries = 0; tries < 8 && avoid.size && avoid.has(describe(exercise(q))); tries++) {
      q.seed++;
      q.index++;
    }
    return q;
  }
  function solved(s, id) {
    return s.history.some((e) => e.operationId === id);
  }
  function complete(s, slot, q, result, id = null) {
    if (s[slot] !== q || !result.fullyWorked || (slot === 'briefing' && (!id || solved(s, id)))) return false;
    const record = {
      ...resultRecord(q, exercise(q), result),
      operationId: id,
      at: Date.now(),
      roundId: s.history.length + 1,
    };
    s.history.push(record);
    s[slot] = null;
    return record;
  }
  if (node) {
    module.exports = { fresh, valid, importLegacy, progress, suggestion, exercise, question, complete, solved };
    return;
  }

  let state = fresh(),
    storageOK = true,
    preserveJournal = false;
  function save(data = state) {
    if (preserveJournal && data === state) return false;
    try {
      root.localStorage.setItem(key, JSON.stringify(data));
      preserveJournal = false;
      return (storageOK = true);
    } catch {
      return (storageOK = false);
    }
  }
  try {
    const existing = root.localStorage.getItem(key);
    if (existing) {
      preserveJournal = true;
      const data = JSON.parse(existing);
      if (!valid(data)) throw Error('Invalid learning journal');
      state = data;
      preserveJournal = false;
    } else {
      const old = root.localStorage.getItem(legacyKey);
      if (old) state = importLegacy(state, JSON.parse(old));
      save();
    }
  } catch {
    storageOK = false;
  }

  function restore(data) {
    if (!valid(data)) throw Error('Invalid learning journal.');
    const updated = copy(data);
    if (!save(updated)) throw Error('Learning data could not be saved in this browser.');
    state = updated;
  }

  // Match Decimal Dungeon's local PIN so families can keep the same code.
  async function pinHash(pin, salt) {
    const key = await root.crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const bits = await root.crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 90000, hash: 'SHA-256' },
      key,
      256,
    );
    return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function button(title, fn, primary = false) {
    const n = el('button', 'al-button' + (primary ? ' al-primary' : ''), title);
    n.type = 'button';
    n.addEventListener('click', fn);
    return n;
  }
  function select(label, options, current) {
    const n = el('select', 'al-input');
    n.setAttribute('aria-label', label);
    for (const [id, text] of options) n.append(new Option(text, id));
    n.value = current ?? '';
    return n;
  }
  function field(title, node) {
    const label = el('label', 'al-field', title);
    label.append(node);
    return label;
  }
  function line(text) {
    return el('p', 'al-line', text);
  }
  const levels = lessons.levels.map((name, i) => [i + 1, name]);

  function launch(options, briefing) {
    const dialog = el('dialog', 'atlas-learning');
    const header = el('div', 'al-header'),
      title = el('h2', 'al-title');
    const notice = el(
      'div',
      'al-warning',
      'Browser storage is unavailable. Download a full backup before leaving.',
    );
    notice.setAttribute('role', 'alert');
    title.id = 'atlas-learning-title';
    title.tabIndex = -1;
    dialog.setAttribute('aria-labelledby', title.id);
    const caption = el('div', 'al-caption');
    const heading = el('div');
    heading.append(caption, title);
    header.append(
      heading,
      button('Back to map', () => dialog.close()),
    );
    const body = el('div', 'al-content');
    dialog.append(header, notice, body);
    document.body.append(dialog);
    let board,
      unlocked = false;
    dialog.addEventListener(
      'close',
      () => {
        board?.destroy();
        dialog.remove();
        options.onClose?.();
      },
      { once: true },
    );
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    function persist() {
      notice.hidden = save();
    }
    function page(name, sub = 'Grade 5   /   Learning center') {
      board?.destroy();
      board = null;
      title.textContent = name;
      caption.textContent = sub;
      body.replaceChildren();
      body.scrollTop = 0;
      notice.hidden = storageOK;
      if (dialog.open) title.focus({ preventScroll: true });
    }
    function importer() {
      const box = el('div', 'al-import'),
        file = el('input'),
        status = line('');
      file.type = 'file';
      file.accept = 'application/json,.json';
      file.hidden = true;
      status.setAttribute('role', 'status');
      file.onchange = async () => {
        const src = file.files[0];
        if (!src) return;
        try {
          if (src.size > 16 * 1024 * 1024) throw Error('File too large.');
          const json = JSON.parse(await src.text());
          if (json.kind !== 'decimal-dungeon-learning') throw Error('Incorrect file.');
          const merged = importLegacy(state, json);
          if (!file.isConnected || !dialog.open) return;
          const added = merged.history.length - state.history.length;
          restore(merged);
          library(
            'Imported ' + added + (added === 1 ? ' solution.' : ' solutions.') + ' Your map is unchanged.',
          );
        } catch {
          status.textContent =
            'Could not import. Choose the learning JSON from Decimal Dungeon and check browser storage.';
        }
        file.value = '';
      };
      const info = el('details', 'al-explain');
      info.append(
        el('summary', '', 'Move learning progress from Decimal Dungeon'),
        line(
          'Open the updated Decimal Dungeon in its original folder and browser. In Parent progress report, choose Export learning for Atlas Command. Select that file here to merge solved problems and keep your current map.',
        ),
        button('Import Decimal Dungeon', () => file.click()),
        file,
        status,
      );
      box.append(info);
      return box;
    }
    function recommendation() {
      const q = suggestion(state),
        card = el('div', 'al-highlight');
      card.append(
        el('div', 'al-caption', 'Next briefing   /   ' + level(q.difficulty)),
        el('h3', 'al-skill', q.title),
        line(q.reason),
      );
      return card;
    }
    function library(message) {
      page('Practice & progress');
      if (message) body.append(line(message));
      const track = progress(state),
        upcoming = recommendation();
      const actions = el('div', 'al-actions');
      actions.append(button('Parent report & settings', () => (unlocked ? report() : gate())));
      upcoming.append(actions);
      body.append(upcoming);
      if (!state.pin || unlocked) body.append(importer());
      const filters = el('div', 'al-row'),
        search = el('input', 'al-input');
      search.placeholder = 'Find a skill or standard';
      search.type = 'search';
      search.setAttribute('aria-label', search.placeholder);
      const difficulty = select('Practice difficulty', levels, 2);
      filters.append(
        el('strong', 'al-count', track.mastered + ' / ' + track.total + ' mastered'),
        search,
        field('Practice level', difficulty),
      );
      const list = el('div', 'al-list');
      function show() {
        list.replaceChildren();
        const query = search.value.trim().toLowerCase();
        for (const item of lessons.list) {
          if (![item.title, item.domain, ...item.codes].join(' ').toLowerCase().includes(query)) continue;
          const record = track.lessons.find((e) => e.lessonId === item.id);
          const row = el('div', 'al-row al-item'),
            skill = el('div', 'al-name');
          skill.append(
            el('strong', '', item.title),
            el('small', '', item.domain + '   ·   ' + item.codes.join(', ')),
          );
          const score = el(
            'span',
            'al-marks' + (record.mastered ? ' al-passed' : ''),
            record.mastered ? '✓ Mastered' : record.qualifying + ' / ' + track.target,
          );
          const start = button('Practice', () => {
            const begin = () => {
              state.practice = question(state, { lessonId: item.id, difficulty: +difficulty.value });
              persist();
              work();
            };
            if (!state.practice) return begin();
            page('Keep your unfinished practice?');
            body.append(
              line(
                'Your saved exercise is ' +
                  lessons.get(state.practice.lessonId).title +
                  '. Starting a new exercise replaces its unfinished work.',
              ),
              button('Resume exercise', work, true),
              button('Start new exercise', begin),
              button('Cancel', () => library()),
            );
          });
          start.setAttribute('aria-label', 'Practice ' + item.title);
          row.append(skill, score, start);
          list.append(row);
        }
        if (!list.childElementCount) list.append(line('No matching skill. Try a topic such as fractions.'));
      }
      search.oninput = show;
      if (state.practice)
        body.append(button('Resume practice · ' + lessons.get(state.practice.lessonId).title, work, true));
      body.append(
        filters,
        line(
          'Earn one mark for each Core or Challenge problem solved independently on the first try. Practice changes your skill record. Only briefings expand your map.',
        ),
        list,
      );
      show();
    }
    function gate() {
      const set = !state.pin;
      page('Parent access');
      const form = el('form', 'al-form');
      const pinInput = () => {
        const input = el('input', 'al-input');
        input.type = 'password';
        input.pattern = '[0-9]{4,8}';
        input.inputMode = 'numeric';
        input.maxLength = 8;
        input.required = true;
        input.autocomplete = set ? 'new-password' : 'current-password';
        return input;
      };
      const pin = pinInput(),
        repeat = pinInput(),
        submit = el('button', 'al-button al-primary', set ? 'Create PIN' : 'Open report');
      const status = line('');
      status.setAttribute('role', 'status');
      form.append(field(set ? 'Choose a 4–8 digit PIN' : 'Parent PIN', pin));
      if (set) form.append(field('Repeat PIN', repeat));
      form.append(
        status,
        submit,
        button('Cancel', () => library()),
      );
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (submit.disabled) return;
        if (set && pin.value !== repeat.value) {
          status.textContent = 'The two PINs differ. Try again.';
          return;
        }
        submit.disabled = true;
        try {
          const salt = set ? root.crypto.getRandomValues(new Uint8Array(16)) : Uint8Array.from(state.pin.salt);
          const hash = await pinHash(pin.value, salt);
          if (!form.isConnected || !dialog.open) return;
          if (!set && hash !== state.pin.hash) {
            status.textContent = 'Incorrect PIN. Try again.';
            pin.select();
            return;
          }
          if (set) {
            state.pin = { salt: Array.from(salt), hash };
            persist();
          }
          unlocked = true;
          report();
        } catch {
          status.textContent = 'This browser could not verify the PIN. Use a regular Safari window.';
        } finally {
          submit.disabled = false;
        }
      };
      body.append(form);
      pin.focus();
    }
    function report() {
      page('Parent report');
      const history = state.history;
      const skill = select(
        'Campaign topic',
        [['', 'Adaptive sequence'], ...lessons.list.map((i) => [i.id, i.title])],
        state.settings.lessonId,
      );
      const difficulty = select(
        'Campaign difficulty',
        [['', 'Adaptive level'], ...levels],
        state.settings.difficulty,
      );
      const mode = select(
        'Decimal workbench',
        [
          ['guided', 'Guided'],
          ['standard', 'Standard'],
          ['challenge', 'Challenge'],
        ],
        state.settings.mode,
      );
      const fields = el('div', 'al-settings');
      fields.append(field('Topic', skill), field('Difficulty', difficulty), field('Decimal workbench', mode));
      const summary = el('div', 'al-summary');
      function sync() {
        state.settings = {
          mode: mode.value,
          lessonId: skill.value || null,
          difficulty: +difficulty.value || null,
        };
        persist();
        summary.replaceChildren(recommendation());
      }
      for (const f of [skill, difficulty, mode]) f.onchange = sync;
      summary.append(recommendation());
      const bar = el('div', 'al-actions');
      bar.append(
        button('Use adaptive progression', () => {
          skill.value = '';
          difficulty.value = '';
          sync();
        }),
        button('Back to practice', () => library(), true),
      );
      body.append(
        summary,
        fields,
        line(
          'Changes apply to the next new briefing. Two independent solutions raise the level. Two assisted solutions lower it. Each fifth operation revisits a mastered skill when available.',
        ),
        bar,
        importer(),
      );
      const summaryLine = el('div', 'al-row al-stats');
      for (const [label, n] of [
        ['Solved', history.length],
        ['Independent', history.filter((e) => e.independent).length],
        ['Hints', history.reduce((n, e) => n + e.hints, 0)],
        ['Retries', history.reduce((n, e) => n + e.retries, 0)],
      ]) {
        const stat = el('span');
        stat.append(el('strong', '', n), el('small', '', label));
        summaryLine.append(stat);
      }
      body.append(summaryLine);
      const tracker = progress(state);
      const details = el('details', 'al-explain');
      details.append(
        el('summary', '', 'By topic · ' + tracker.mastered + ' of ' + tracker.total + ' mastered'),
      );
      for (const r of tracker.lessons.filter((r) => r.completed)) {
        const row = el('div', 'al-row al-item');
        row.append(
          el('strong', 'al-name', lessons.get(r.lessonId).title),
          el('span', '', r.independent + ' of ' + r.completed + ' independent'),
          el('span', 'al-marks', r.mastered ? '✓ Mastered' : r.qualifying + ' / ' + tracker.target),
        );
        details.append(row);
      }
      body.append(details, el('h3', 'al-skill', 'Problem history'));
      if (!history.length) body.append(line('Solved problems will appear here.'));
      const records = el('div'),
        more = button('Show earlier problems', load);
      let count = history.length;
      function load() {
        for (let i = 0; i < 20 && count > 0; i++) {
          const entry = history[--count];
          const box = el('details', 'al-explain');
          const when = new Date(entry.at).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          });
          box.append(
            el(
              'summary',
              '',
              when + '  ·  ' + lessons.get(entry.lessonId).title + '  ·  ' + level(entry.difficulty),
            ),
            line(
              (entry.legacy ? 'Decimal Dungeon' : entry.operationId ? 'Briefing' : 'Practice') +
                '  ·  ' +
                (entry.independent ? 'Independent' : 'Assisted') +
                '  ·  ' +
                entry.hints +
                ' hints  ·  ' +
                entry.retries +
                ' retries',
            ),
            el('strong', '', entry.prompt + '   →   ' + entry.answer),
          );
          if (Array.isArray(entry.work)) {
            const steps = el('ol');
            for (const w of entry.work) steps.append(el('li', '', w.prompt + '  ' + w.answer));
            box.append(steps);
          }
          if (entry.paper) {
            const paper = root.DungeonPaper.review(entry.paper);
            if (paper) box.append(paper);
          }
          records.append(box);
        }
        more.hidden = !count;
      }
      body.append(records, more);
      load();
    }
    function authorize() {
      dialog.close();
      options.onSuccess?.();
    }
    function work() {
      const slot = briefing ? 'briefing' : 'practice',
        q = state[slot];
      const lesson = lessons.get(q.lessonId);
      page(
        briefing ? 'Command briefing' : 'Practice',
        briefing ? 'World paused   /   ' + options.label : 'Grade 5   /   ' + lesson.domain,
      );
      const top = el('div', 'al-row al-question');
      top.append(el('strong', 'al-name', lesson.title), el('span', 'al-level', level(q.difficulty)));
      if (!briefing) top.append(button('Lesson list', () => library()));
      const guide = el('details', 'al-example');
      guide.append(el('summary', '', 'Worked example'), line(lesson.tutorial.intro));
      const steps = el('ol');
      for (const step of lesson.tutorial.steps) steps.append(el('li', '', step));
      guide.append(steps);
      if (lesson.tutorial.model) guide.append(root.DungeonLessonBoard.model(lesson.tutorial.model));
      const host = el('div', 'al-board');
      body.append(top, guide, host);
      if (briefing)
        body.append(
          line('Finish one problem to approve this route. Hints and retries are welcome. Take your time.'),
        );
      const problem = exercise(q);
      const mount = problem.kind === 'lesson' ? root.DungeonLessonBoard.mount : root.MathWorkbench.mount;
      board = mount(host, {
        problem,
        draft: q.draft,
        mode: state.settings.mode,
        onDraft(draft) {
          if (state[slot] === q) {
            q.draft = draft;
            persist();
          }
        },
        onComplete(result) {
          if (!dialog.open) return;
          const record = complete(state, slot, q, result, briefing ? options.id : null);
          if (!record) return;
          persist();
          if (briefing) return authorize();
          page('Problem complete');
          const mark = progress(state).lessons.find((e) => e.lessonId === q.lessonId);
          const card = el('div', 'al-highlight');
          card.append(
            el('div', 'al-caption', record.independent ? 'Independent solution' : 'Solved with help'),
            el('h3', 'al-skill', record.prompt + '   →   ' + record.answer),
            line(
              lesson.title + '   ·   ' + (mark.mastered ? 'Mastered' : mark.qualifying + ' of 3 mastery marks'),
            ),
          );
          const actions = el('div', 'al-actions');
          actions.append(
            button(
              'Practice again',
              () => {
                state.practice = question(state, q);
                persist();
                work();
              },
              true,
            ),
            button('Lesson list', () => library()),
          );
          body.append(card, actions);
          if (record.paper) body.append(root.DungeonPaper.review(record.paper));
        },
      });
    }
    if (briefing) {
      if (solved(state, options.id)) {
        dialog.remove();
        options.onSuccess?.();
        options.onClose?.();
        return;
      }
      if (!state.briefing) {
        state.briefing = question(state, suggestion(state));
        persist();
      }
      work();
    } else library();
    dialog.showModal();
    title.focus({ preventScroll: true });
  }

  root.AtlasLearning = {
    open(options = {}) {
      launch(options, false);
    },
    briefing(options) {
      launch({ ...options, id: String(options.id) }, true);
    },
    next: () => suggestion(state),
    backup: () => copy(state),
    valid,
    restore,
    get storageAvailable() {
      return storageOK;
    },
  };
})(globalThis);
