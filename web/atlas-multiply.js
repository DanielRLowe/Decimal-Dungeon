// Atlas keeps the original lesson's seed and mosaic. Work from the largest
// strip down, and from the rightmost digit left within each strip.
(function (root) {
  'use strict';
  const digits = (n) => [...String(n)].reverse().map(Number);
  const places = ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands', 'hundred thousands', 'millions'];
  function factHint(a, b) {
    const small = Math.min(a, b),
      large = Math.max(a, b);
    if (!small) return 'A number times zero is zero.';
    if (small === 1) return 'One copy of a number is that number.';
    if (large >= 8)
      return 'Start with ' + small + ' × 10 = ' + small * 10 + '. Take away ' + (10 - large) * small + '.';
    if (small <= 3) return 'Try ' + Array(small).fill(large).join(' + ') + '.';
    if (large === 4) return 'Double ' + small + ' to get ' + small * 2 + '. Now double that.';
    if (large === 5) return 'Take half of ' + small * 10 + '. Five groups are half of ten groups.';
    return 'Start with ' + small + ' × 5 = ' + small * 5 + '. Add ' + (large - 5) * small + ' more.';
  }
  function guided(problem) {
    const [a, b] = problem.factors;
    const top = digits(a),
      bottom = digits(b),
      rows = [],
      steps = [];
    for (let shift = bottom.length - 1; shift >= 0; shift--) {
      const factor = bottom[shift];
      if (!factor) continue;
      const part = factor * 10 ** shift;
      const row = rows.length;
      rows.push({ part, shift });
      let carry = 0;
      for (const [col, n] of top.entries()) {
        const value = factor * n + carry;
        let detail = 'Multiply the two highlighted digits. Enter the whole result.';
        if (!col && shift)
          detail =
            'The ' +
            factor +
            ' stands for ' +
            part +
            '. ' +
            (shift === 1 ? 'The zero holds the ones place.' : 'Two zeros hold the tens and ones places.');
        else if (carry)
          detail =
            'We wrote ' +
            steps.at(-1).answer.slice(-1) +
            ' and carried ' +
            carry +
            '. Multiply first, then add the carry.';
        else if (!col && row)
          detail = 'Start a fresh row with the ' + places[shift] + ' digit. Start on the right again.';
        steps.push({
          phase: 'multiply',
          row,
          col,
          carry,
          prompt: factor + ' × ' + n + (carry ? ' + ' + carry : '') + ' = ?',
          detail,
          answer: String(value),
          hint: factHint(factor, n) + (carry ? ' Then add the carry of ' + carry + '.' : ''),
        });
        carry = Math.floor(value / 10);
      }
    }
    if (rows.length > 1) {
      const values = rows.map((r) => digits(r.part * a));
      let carry = 0;
      for (let col = 0; col < Math.max(...values.map((v) => v.length)); col++) {
        const terms = values.filter((v) => col < v.length).map((v) => v[col]);
        if (terms.length === 1 && !carry) break; // Copy the remaining leading digits.
        if (carry) terms.push(carry);
        const value = terms.reduce((x, y) => x + y, 0);
        steps.push({
          phase: 'add',
          col,
          carry,
          answer: String(value),
          prompt: terms.join(' + ') + ' = ?',
          detail: !col
            ? 'Now add the rows. Start in the ones column.'
            : 'Add the ' + places[col] + ' column.' + (carry ? ' Include the ' + carry + ' we carried.' : ''),
          hint:
            'Start with ' +
            terms[0] +
            ' and count up ' +
            terms.slice(1).join(', then ') +
            '. Enter the full sum.',
        });
        carry = Math.floor(value / 10);
      }
    }
    const solution = String(a * b);
    steps.push({
      phase: 'total',
      prompt: 'How many tiles are there?',
      answer: solution,
      detail: 'Read your total from the bottom row, left to right.',
      hint: 'Copy the digits in the green row. Keep any zeros in their places.',
    });
    const model = { type: 'long-product', top, bottom, rows };
    return { ...problem, steps, model, solution, legacyAnswers: problem.steps.map((s) => s.answer) };
  }

  // Preserve paper, retries, and fully checked strips from an older save.
  // Only regenerate credit for a strip whose old answer can be verified.
  function migrate(p, draft, matches) {
    const old = p.legacyAnswers;
    if (!draft || draft.identity !== JSON.stringify([p.lessonId, p.prompt, old])) return {};
    let count = 0;
    for (const value of draft.verified) {
      if (count === old.length - 1 || !matches({ answer: old[count] }, value)) break;
      count++;
    }
    // Warm-up used to split the top factor. Its old strips are only a full
    // row once both are checked.
    const complete = p.model.rows.length === 1 ? Number(count === old.length - 1) : count;
    const verified = p.steps.filter((s) => s.row < complete).map((s) => s.answer);
    return { ...draft, verified, value: '', hinted: false };
  }

  function retry(step, value, matches) {
    if (step.phase === 'total') return 'Read the green digits from left to right. Remember any zeros.';
    const n = Number(step.answer);
    if (step.carry && matches({ answer: n - step.carry }, value))
      return 'Almost there. Add the carry of ' + step.carry + ' to your answer.';
    if (n >= 10 && matches({ answer: n % 10 }, value))
      return 'That is the right last digit. Type the whole result and I’ll carry for you.';
    return 'Try the highlighted digits again. Hint gives you a smaller calculation.';
  }

  // Rebuild only what the child has checked. Never put future digits in the DOM.
  function sheet(model, steps, index) {
    const { rows, top } = model;
    const written = rows.map((r) => Array(r.shift).fill(0)),
      sum = [];
    for (let i = 0; i < index; i++) {
      const s = steps[i];
      const multiplying = s.phase === 'multiply';
      const target = multiplying ? written[s.row] : sum;
      const col = s.col + (multiplying ? rows[s.row].shift : 0);
      target[col] = Number(s.answer) % 10;
      const end = multiplying ? s.col === top.length - 1 : steps[i + 1].phase === 'total';
      if (end && Number(s.answer) >= 10) target[col + 1] = Math.floor(Number(s.answer) / 10);
    }
    const step = steps[index];
    if (step.phase === 'total' && rows.length > 1) sum.push(...written[0].slice(sum.length));
    return { written, sum };
  }

  function view(fig, model, { verified, step, steps }) {
    const { top, bottom, rows } = model;
    const { written, sum } = sheet(model, steps, verified.length);
    const product = step.phase === 'multiply',
      add = step.phase === 'add';
    const cols = top.length + bottom.length;
    const el = (tag, cls, text = '') => {
      const n = document.createElement(tag);
      n.className = cls;
      n.textContent = text;
      return n;
    };
    fig.classList.add('mp-grid');
    fig.style.setProperty('--mp-cols', cols);
    const current = rows[step.row];
    function line(label, values, cls, style, slot = -1) {
      const row = el('div', 'mp-row ' + cls);
      row.append(el('span', 'mp-label', label));
      for (let i = cols - 1; i >= 0; i--) {
        const digit = values[i],
          type = style?.(i, digit);
        row.append(el('span', 'mp-cell ' + (type || ''), i === slot ? '?' : (digit ?? '')));
      }
      fig.append(row);
    }
    function carry(active) {
      const values = [];
      if (active && step.carry) values[step.col] = step.carry;
      line(values.length ? 'Carry' : '', values, 'mp-carry', (_, n) => (n ? 'mp-in' : ''));
    }
    carry(product);
    line('', top, 'mp-factor', (i) => (product && step.col === i ? 'mp-pick' : ''));
    line('×', bottom, 'mp-factor mp-rule', (i) => (product && current.shift === i ? 'mp-pick' : ''));
    if (rows.length > 1) carry(add);
    rows.forEach((r, j) => {
      const active = step.row === j;
      const finished = rows.length === 1 && step.phase === 'total';
      const slot = active ? step.col + r.shift : -1;
      const label = add && j === rows.length - 1 ? '+' : '× ' + r.part;
      line(
        label,
        written[j],
        finished ? 'mp-complete' : active ? 'mp-working' : '',
        (i, n) =>
          i === slot
            ? 'mp-slot'
            : add && i === step.col && n != null
              ? 'mp-pick'
              : i < r.shift
                ? 'mp-zero'
                : '',
        slot,
      );
    });
    if (rows.length > 1)
      line(
        'Total',
        sum,
        'mp-total ' + (step.phase === 'total' ? 'mp-complete' : ''),
        (i) => (add && i === step.col ? 'mp-slot' : ''),
        add ? step.col : -1,
      );
  }
  const api = { guided, migrate, sheet, view, retry };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AtlasMultiply = api;
})(globalThis);
