/* Atlas Command's local Grade 5 journal. Each timed question has a unique ID.
   A problem can be retried with that ID after a crash without grading twice. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const lessons = node ? require('./lessons.js') : root.DungeonLessons;
  const math = node ? require('./math.js') : root.DungeonMath;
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
    practiceSet: null,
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
  function validQuestion(q, answerOnly = false) {
    if (q === null) return true;
    if (!validSkill(q) || !positive(q.index) || !positive(q.seed) || typeof q.reason !== 'string')
      return false;
    if (q.variant !== undefined && q.variant !== 1) return false;
    const d = q.draft;
    if (d === null) return true;
    if (!object(d) || !positive(d.hints)) return false;
    if (answerOnly || lessons.get(q.lessonId).world === undefined) {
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
  function setRecords(s) {
    return s.history.filter((e) => e.setId === s.practiceSet.id);
  }
  function validOptions(options) {
    return (
      object(options) &&
      positive(options.goal) &&
      options.goal >= 1 &&
      options.goal <= 100 &&
      (options.lessonId === null || lessons.has(options.lessonId)) &&
      [null, 1, 2, 3].includes(options.difficulty) &&
      typeof options.answerOnly === 'boolean'
    );
  }
  function validSet(s) {
    const set = s.practiceSet;
    if (set == null) return true; // v1 saves before counted practice
    if (!validOptions(set) || !positive(set.id) || !validQuestion(set.current, set.answerOnly)) return false;
    const done = setRecords(s).length;
    return set.current === null
      ? done === set.goal
      : done < set.goal &&
          (!set.lessonId || set.current.lessonId === set.lessonId) &&
          (!set.difficulty || set.current.difficulty === set.difficulty);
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
          (e.setId === undefined ||
            (positive(e.setId) &&
              positive(e.setGoal) &&
              e.setGoal <= 100 &&
              e.setGoal >= 1 &&
              typeof e.answerOnly === 'boolean' &&
              e.operationId === null)) &&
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
              e.work.every(
                (w) => object(w) && typeof w.prompt === 'string' && typeof w.answer === 'string',
              ))),
      ) &&
      validSet(s)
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

  // Short checks have their own record and difficulty. Only fully worked
  // solutions can award mastery or change the next campaign problem.
  function worked(s) {
    return s.history.filter((entry) => !entry.answerOnly);
  }
  function progress(s) {
    return lessons.tracker([{ history: worked(s) }]);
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
  // Introduce five skills together. Each mastered skill makes room for a
  // new one. Even an assisted answer moves that skill to the back of the line.
  const rotation = [
    'place-value',
    'whole-multiply',
    'decimal-compare',
    'expressions-order',
    'powers-of-ten',
    'decimal-forms',
    'unit-conversions',
    'fraction-sharing',
    'coordinate-grid',
    'decimal-round',
    'whole-divide',
    'decimal-tenths',
    'expressions-write',
    'shape-families',
    'fraction-add',
    'decimal-hundredths',
    'line-plots',
    'fraction-subtract',
    'unit-cubes',
    'pattern-pairs',
    'decimal-align',
    'fraction-of-quantity',
    'prism-volume',
    'decimal-carry',
    'coordinate-stories',
    'fraction-area',
    'decimal-subtract',
    'fraction-scaling',
    'composite-volume',
    'decimal-multiply',
    'mixed-products',
    'decimal-divide',
    'fraction-divide-whole',
    'decimal-thousandths',
    'whole-divide-fraction',
    'decimal-three',
    'decimal-pairs',
  ];
  function rotate(history, skills, review) {
    const recent = new Set(history.slice(-4).map((e) => e.lessonId));
    const mastered = new Set(skills.filter((e) => e.mastered).map((e) => e.lessonId));
    const available = rotation.filter((id) => !mastered.has(id) && !recent.has(id));
    const reviews = rotation.filter((id) => mastered.has(id) && !recent.has(id));
    if ((review || !available.length) && reviews.length) {
      const priority = (id) => {
        const i = history.findLastIndex((e) => e.lessonId === id);
        const missed = history
          .filter((e) => e.lessonId === id)
          .slice(-2)
          .filter((e) => !e.independent).length;
        return history.length - i + missed * 5;
      };
      return reviews.sort((a, b) => priority(b) - priority(a))[0];
    }
    // A learner who still needs help on all five topics gets a new
    // skill on a review turn, rather than repeating the same five forever.
    if (review && !mastered.size && history.length >= 10) {
      const introduced = new Set(history.map((e) => e.lessonId));
      return available.find((id) => !introduced.has(id)) || available[0];
    }
    return available[0];
  }
  function suggestion(s) {
    if (s.briefing) {
      const { lessonId, difficulty } = s.briefing;
      return {
        lessonId,
        difficulty,
        title: lessons.get(lessonId).title,
        reason: 'Continue the unfinished math break. ' + s.briefing.reason,
      };
    }
    const { settings } = s,
      history = worked(s);
    const skills = progress(s).lessons;
    const operationCount = history.filter((e) => e.operationId !== null).length;
    let lessonId = settings.lessonId,
      context = '';
    if (lessonId) context = 'A parent chose this topic. ';
    else lessonId = rotate(history, skills, (operationCount + 1) % 5 === 0);
    const skill = skills.find((item) => item.lessonId === lessonId);
    if (!settings.lessonId)
      context = skill.mastered
        ? 'Review a mastered skill based on time away and recent help. '
        : skill.completed
          ? 'Back to this skill after a few others. '
          : 'New skill in your rotation. ';
    const performance = levelFor(history.filter((e) => e.lessonId === lessonId));
    return {
      lessonId,
      title: lessons.get(lessonId).title,
      difficulty: settings.difficulty || performance.difficulty,
      reason:
        context +
        (settings.difficulty ? 'A parent chose this difficulty.' : performance.reason) +
        ' ' +
        (skill.mastered ? 'Mastered.' : skill.qualifying + ' of 3 mastery marks.'),
    };
  }
  function exercise({ lessonId, difficulty, index, seed, variant }) {
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    if (variant && lessonId === 'place-value') {
      const pv = node ? require('./atlas-place-value.js') : root.AtlasPlaceValue;
      return pv.make(difficulty, index, random);
    }
    const p = lessons.make(lessonId, difficulty, index, random);
    if (lessonId === 'whole-multiply') {
      const products = node ? require('./atlas-multiply.js') : root.AtlasMultiply;
      return products.guided(p);
    }
    return p;
  }
  function question(s, choice) {
    const past = s.history.filter((e) => e.lessonId === choice.lessonId);
    const q = {
      variant: 1,
      lessonId: choice.lessonId,
      difficulty: choice.difficulty,
      reason: choice.reason || 'Practice',
      index: past.length,
      seed: Math.floor(Math.random() * 4294967296),
      draft: null,
    };
    const avoid = new Set(past.slice(-3).map((e) => e.prompt));
    for (const pending of [s.briefing, s.practice, s.practiceSet?.current]) {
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

  // Distill the primary question, which is often followed by a proof or
  // estimate in the regular lesson. Keep the common board's exact decimal,
  // equivalent fraction, multiple choice and coordinate checkers.
  function answerProblem(q) {
    const p = exercise(q),
      steps = p.steps;
    let prompt = describe(p),
      model,
      step;
    if (!steps) {
      step = {
        prompt: p.op === '-' ? 'What is the difference?' : 'What is the sum?',
        answer: math.analyze(p).answer,
        hint: 'Line up the decimal points. Fill empty decimal places with zeros.',
      };
    } else {
      step = steps.at(-1);
      switch (q.lessonId) {
        case 'expressions-order':
          step = { ...step, prompt: 'What is the value?', hint: lessons.get(q.lessonId).tutorial.intro };
          break;
        case 'expressions-write':
          step = steps[1];
          break;
        case 'pattern-pairs':
          model = p.model;
          step = { ...step, prompt: 'Plot the point after two turns.' };
          break;
        case 'place-value':
          model = p.model;
          step = { ...step, prompt: 'Your answer' };
          break;
        case 'decimal-forms':
          if (q.index % 2) {
            prompt = 'Which words name ' + steps[1].answer + '?';
            step = steps[2];
          } else step = steps[1];
          break;
        case 'decimal-round':
          step = {
            ...step,
            prompt: 'Enter the rounded number.',
            hint: 'Check the digit one place to the right. Round up for 5 or more.',
          };
          break;
        case 'whole-multiply':
          step = {
            answer: p.solution,
            prompt: 'Enter the number of tiles.',
            hint: 'Multiply the rows by the tiles per row.',
          };
          break;
        case 'whole-divide': {
          const n = steps.at(-2).answer,
            r = step.answer;
          const answer = [n + ' R ' + r, n + ' remainder ' + r, n + ', ' + r, p.solution];
          if (+r === 0) answer.push(n);
          step = {
            answer,
            prompt: 'Enter the quotient and remainder, like 12 R 3.',
            hint: 'Divide the number of cards by the size of a full envelope. R stands for loose cards.',
          };
          break;
        }
        case 'fraction-of-quantity':
          prompt = prompt.replace(' by two routes', '');
          step = {
            ...steps[1],
            prompt: 'How many liters is that?',
            hint: 'Multiply the amount of water by the requested fraction.',
          };
          break;
        case 'fraction-area':
          model = p.model;
          break;
        case 'fraction-scaling':
          step = steps[1];
          break;
        case 'fraction-divide-whole':
        case 'whole-divide-fraction':
          step = steps[2];
          break;
        case 'line-plots':
          prompt = prompt.replace(' Build a line plot of these measurements.', '');
          step = {
            ...step,
            prompt:
              q.difficulty === 3
                ? 'If all the strips shared the total length equally, how many feet would each get?'
                : step.prompt,
            hint:
              q.difficulty === 3
                ? 'Add the lengths and divide by the number of strips.'
                : 'Add all lengths using a common denominator.',
          };
          break;
        case 'unit-cubes':
          model = p.model;
          step = steps[2];
          break;
        case 'prism-volume':
          if (p.model) {
            model = p.model;
            step = steps[1];
          }
          break;
        case 'composite-volume':
          model = p.model;
          break;
        case 'coordinate-grid':
          model = p.model;
          if (q.difficulty > 1) {
            prompt = 'Point A is at (' + steps[2].answer + ').';
            model = { ...p.model, points: [[+steps[0].answer, +steps[1].answer, 'A']] };
          }
          break;
        case 'coordinate-stories':
          model = p.model;
          step = steps[2];
          break;
        case 'shape-families':
          step = steps[0];
          break;
      }
    }
    // The one-question board deliberately omits intermediary workmats.
    return { kind: 'lesson', lessonId: 'single/' + q.lessonId, prompt, model, steps: [step] };
  }
  function setQuestion(s) {
    const set = s.practiceSet;
    const entries = set.answerOnly ? s.history : worked(s);
    let lessonId = set.lessonId;
    if (!lessonId) {
      // Short checks rotate on their own, without changing campaign mastery.
      const skills = lessons.tracker([{ history: entries }]).lessons;
      lessonId = rotate(entries, skills, (setRecords(s).length + 1) % 5 === 0);
    }
    const recommendation = levelFor(entries.filter((e) => e.lessonId === lessonId));
    const difficulty = set.difficulty || recommendation.difficulty;
    return question(s, { lessonId, difficulty, reason: set.difficulty ? '' : recommendation.reason });
  }
  function startSet(s, options) {
    if (!validOptions(options)) throw Error('Choose a valid practice goal, topic and difficulty.');
    const { goal, lessonId, difficulty, answerOnly } = options;
    s.practiceSet = {
      id: s.history.reduce((max, e) => Math.max(max, e.setId || 0), 0) + 1,
      goal,
      lessonId,
      difficulty,
      answerOnly,
      current: null,
    };
    s.practiceSet.current = setQuestion(s);
    return s.practiceSet;
  }
  function finishInSet(s, q, result) {
    const set = s.practiceSet;
    if (!q || set?.current !== q || !result.fullyWorked) return false;
    const problem = set.answerOnly ? answerProblem(q) : exercise(q);
    const record = {
      ...resultRecord(q, problem, result),
      operationId: null,
      at: Date.now(),
      roundId: s.history.length + 1,
      setId: set.id,
      setGoal: set.goal,
      answerOnly: set.answerOnly,
    };
    s.history.push(record);
    set.current = setRecords(s).length < set.goal ? setQuestion(s) : null;
    return record;
  }
  if (node) {
    module.exports = {
      fresh,
      valid,
      importLegacy,
      progress,
      suggestion,
      exercise,
      question,
      complete,
      solved,
      answerProblem,
      startSet,
      finishInSet,
    };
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

  function launch(options, briefing, counted = false) {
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
        el('div', 'al-caption', 'Next math break   /   ' + level(q.difficulty)),
        el('h3', 'al-skill', q.title),
        line(q.reason),
      );
      return card;
    }
    function setHome() {
      page('Math practice', 'Grade 5   /   Practice set');
      const set = state.practiceSet;
      const setup = el('form', 'al-setup');
      const goal = el('input', 'al-input');
      goal.type = 'number';
      goal.required = true;
      goal.min = '1';
      goal.max = '100';
      goal.step = '1';
      goal.value = set?.goal || 10;
      const topic = select(
        'Practice topic',
        [['', 'Mixed skills'], ...lessons.list.map((l) => [l.id, l.title])],
        set?.lessonId,
      );
      const difficulty = select('Set difficulty', [['', 'Adaptive'], ...levels], set?.difficulty);
      const fields = el('div', 'al-set-fields');
      fields.append(field('Problems', goal), field('Topic', topic), field('Difficulty', difficulty));
      const modes = el('fieldset', 'al-modes');
      modes.append(el('legend', '', 'How do you want to solve?'));
      for (const [id, label, copy] of [
        ['short', 'Answer only', 'One answer per problem. Your score goes in your practice history.'],
        [
          'full',
          'Show every step',
          'Work through each step. Independent Core and Challenge solutions earn mastery marks.',
        ],
      ]) {
        const card = el('label'),
          radio = el('input'),
          description = el('div');
        radio.type = 'radio';
        radio.name = 'mode';
        radio.value = id;
        radio.checked = (set?.answerOnly ?? true) === (id === 'short');
        radio.setAttribute('aria-label', label);
        description.append(el('strong', '', label), line(copy));
        card.append(radio, description);
        modes.append(card);
      }
      const note = line('');
      const update = () => {
        note.textContent = [
          topic.value ? '' : 'Mixed skills rotate after each problem.',
          difficulty.value ? '' : 'Adaptive difficulty changes separately for each skill.',
          'Take your time. Retries count once you solve the problem.',
        ]
          .filter(Boolean)
          .join(' ');
      };
      topic.onchange = difficulty.onchange = update;
      update();
      const begin = el('button', 'al-button al-primary', 'Start practice');
      begin.type = 'submit';
      setup.append(fields, modes, note, begin);
      setup.onsubmit = (e) => {
        e.preventDefault();
        const options = {
          goal: +goal.value,
          lessonId: topic.value || null,
          difficulty: +difficulty.value || null,
          answerOnly: setup.elements.mode.value === 'short',
        };
        const start = () => {
          startSet(state, options);
          persist();
          setWork();
        };
        if (!set?.current) return start();
        page('Replace the current set?');
        body.append(
          line(
            'You have solved ' +
              setRecords(state).length +
              ' of ' +
              set.goal +
              '. Starting a new set keeps those results and replaces the unfinished problem.',
          ),
          button('Resume set', () => setWork(), true),
          button('Start new set', start),
        );
      };
      if (set) {
        const n = setRecords(state).length,
          card = el('div', 'al-highlight al-set-previous');
        const label = el('div');
        label.append(
          el('div', 'al-caption', set.current ? 'Saved practice' : 'Last set complete'),
          el('h3', 'al-skill', n + ' of ' + set.goal + ' solved'),
          line(
            (set.lessonId ? lessons.get(set.lessonId).title : 'Mixed skills') +
              '  ·  ' +
              (set.answerOnly ? 'Answer only' : 'Show every step'),
          ),
        );
        card.append(
          label,
          set.current ? button('Resume set', () => setWork(), true) : button('See results', setSummary),
        );
        body.append(card);
      }
      body.append(setup);
    }
    function setSummary() {
      const records = setRecords(state),
        total = records.length;
      page(
        'Practice complete',
        'Grade 5   /   ' + (state.practiceSet.answerOnly ? 'Answer only' : 'Show every step'),
      );
      const stats = el('div', 'al-highlight');
      stats.setAttribute('role', 'status');
      stats.append(
        el('div', 'al-caption', 'Goal reached'),
        el('h3', 'al-skill', total + ' of ' + state.practiceSet.goal + ' solved'),
        line(
          records.filter((e) => e.independent).length +
            ' correct on the first try without hints. Every completed problem counts toward your goal.',
        ),
      );
      const actions = el('div', 'al-actions');
      actions.append(
        button('New set', setHome, true),
        button('Return to map', () => dialog.close()),
      );
      const details = el('details', 'al-explain');
      details.append(el('summary', '', 'Review these answers'));
      records.forEach((e, i) => {
        const row = el('div', 'al-review');
        row.append(
          el('strong', '', i + 1 + '. ' + e.prompt),
          line(
            e.answer +
              '   ·   ' +
              (e.independent ? 'Independent' : e.hints + ' hints · ' + e.retries + ' retries'),
          ),
        );
        details.append(row);
      });
      body.append(stats, actions, details);
    }
    function setWork(correct = false) {
      const set = state.practiceSet,
        q = set.current;
      if (!q) return setSummary();
      const n = setRecords(state).length;
      page(
        'Problem ' + (n + 1) + ' of ' + set.goal,
        'Math practice   /   ' + (set.answerOnly ? 'Answer only' : 'Show every step'),
      );
      const progress = el('progress', 'al-progress');
      progress.max = set.goal;
      progress.value = n;
      progress.setAttribute('aria-label', 'Solved problems');
      const header = el('div', 'al-row al-question');
      header.append(
        el('span', 'al-count', (correct ? 'Correct!  ·  ' : '') + n + ' of ' + set.goal + ' solved'),
        button('Set options', setHome),
      );
      header.firstChild.setAttribute('role', 'status');
      body.append(header, progress);
      const problem = set.answerOnly ? answerProblem(q) : exercise(q);
      const host = el('div', 'al-board' + (set.answerOnly ? ' al-direct' : ''));
      const skill = el('div', 'al-row al-question');
      skill.append(
        el('strong', 'al-name', lessons.get(q.lessonId).title),
        el('span', 'al-level', level(q.difficulty)),
      );
      body.append(skill);
      if (!set.difficulty) body.append(line(q.reason));
      body.append(host);
      const mount = problem.kind === 'lesson' ? root.DungeonLessonBoard.mount : root.MathWorkbench.mount;
      board = mount(host, {
        problem,
        draft: q.draft,
        mode: state.settings.mode,
        onDraft(draft) {
          if (set.current === q) {
            q.draft = draft;
            persist();
          }
        },
        onComplete(result) {
          if (!dialog.open || !finishInSet(state, q, result)) return;
          persist();
          setWork(true);
        },
      });
      if (set.answerOnly) host.querySelector('.lc-submit').textContent = 'Check answer';
      host.querySelector('.lc-input,.lc-option')?.focus({ preventScroll: true });
    }

    function library(message) {
      page('Practice & progress');
      if (message) body.append(line(message));
      const track = progress(state),
        upcoming = recommendation();
      const actions = el('div', 'al-actions');
      actions.append(button('Math practice', setHome, true));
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
          'Earn one mark for each Core or Challenge problem solved independently on the first try. Full practice builds mastery. Math breaks unlock more campaign time.',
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
          const salt = set
            ? root.crypto.getRandomValues(new Uint8Array(16))
            : Uint8Array.from(state.pin.salt);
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
          'Changes apply to the next new math break. The adaptive sequence rotates skills after each problem. Two independent solutions in a skill raise its level. Two assisted solutions lower it. Every fifth break problem reviews a mastered skill when available.',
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
      const sessions = new Map();
      for (const entry of history)
        if (entry.setId !== undefined) {
          if (!sessions.has(entry.setId)) sessions.set(entry.setId, []);
          sessions.get(entry.setId).push(entry);
        }
      if (sessions.size) {
        const list = el('details', 'al-explain');
        list.append(el('summary', '', 'Practice sets · ' + sessions.size));
        for (const records of Array.from(sessions.values()).reverse()) {
          const last = records.at(-1),
            when = new Date(last.at).toLocaleDateString();
          list.append(
            line(
              when +
                '  ·  ' +
                (last.answerOnly ? 'Answer only' : 'Show every step') +
                '  ·  ' +
                records.length +
                ' of ' +
                last.setGoal +
                ' solved  ·  ' +
                records.filter((e) => e.independent).length +
                ' independent',
            ),
          );
        }
        list.append(
          line('Answer-only scores count toward the set goal. Only full solutions earn mastery marks.'),
        );
        body.append(list);
      }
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
              (entry.legacy
                ? 'Decimal Dungeon'
                : entry.operationId
                  ? entry.operationId.startsWith('time-')
                    ? 'Math break'
                    : 'Briefing'
                  : entry.answerOnly
                    ? 'Answer only'
                    : 'Practice') +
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
        briefing ? 'Math break' : 'Practice',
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
      body.append(top);
      if (briefing || q.reason !== 'Practice') body.append(line(q.reason));
      body.append(guide, host);
      if (briefing)
        body.append(
          line('Finish the work to unlock more play time. Use hints or retry as often as you need.'),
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
              lesson.title +
                '   ·   ' +
                (mark.mastered ? 'Mastered' : mark.qualifying + ' of 3 mastery marks'),
            ),
          );
          const actions = el('div', 'al-actions');
          actions.append(
            button(
              'Switch skill',
              () => {
                const next = suggestion({
                  ...state,
                  briefing: null,
                  settings: { lessonId: null, difficulty: null },
                });
                state.practice = question(state, next);
                persist();
                work();
              },
              true,
            ),
            button(
              'Practice again',
              () => {
                state.practice = question(state, q);
                persist();
                work();
              },
              false,
            ),
            button('Lesson list', () => library()),
          );
          body.append(card, actions);
          if (record.paper) body.append(root.DungeonPaper.review(record.paper));
        },
      });
      if (dialog.open) host.querySelector('.lc-multiply .lc-input')?.focus({ preventScroll: true });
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
    } else if (counted) setHome();
    else library();
    dialog.showModal();
    (body.querySelector('.lc-multiply .lc-input') || title).focus({ preventScroll: true });
  }

  root.AtlasLearning = {
    practice(options = {}) {
      launch(options, false, true);
    },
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
