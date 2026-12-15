// New Atlas questions use these formats. Saved Decimal Dungeon exercises keep
// their original generator so a partially answered problem never changes.
(function (root) {
  const columns = ['ones', 'tenths', 'hundredths', 'thousandths'];
  const step = (prompt, answer, hint) => ({ prompt, answer: String(answer), hint });
  function make(level, index, random = Math.random) {
    const pick = (l, r) => l + Math.floor(random() * (r - l + 1));
    const digit = pick(2, 9),
      other = ((digit + pick(1, 8) - 1) % 9) + 1;
    const unit = 10 ** level;
    const number = (n) => (n / unit).toFixed(level);
    const col = columns[level],
      left = columns[level - 1];
    const value = number(digit),
      first = number(10 * digit);
    const digits = Array.from({ length: level + 1 }, () => pick(1, 9));
    digits[level] = digit;
    digits[level - 1] = other;
    const text = digits[0] + '.' + digits.slice(1).join('');
    const chart = (row) => ({
      type: 'table',
      headers: columns.slice(0, level + 1),
      rows: [row.map(String)],
      caption: 'Place-value chart',
    });
    const problem = (prompt, steps, model) => ({
      kind: 'lesson',
      world: 0,
      lessonId: 'place-value',
      level,
      prompt,
      steps,
      ...(model ? { model } : {}),
    });
    const identify = step(
      'Which digit is in the ' + col + ' place?',
      digit,
      'Count ' + level + ' place' + (level === 1 ? '' : 's') + ' right from the decimal point.',
    );
    const worth = step(
      'What is the value of the ' + digit + ' in that place?',
      value,
      'Keep that digit in the same column and replace the other digits with zeros.',
    );
    const jump = level === 1 ? 1 : pick(1, level);
    const factor = 10 ** jump;
    const destination = columns[level - jump];
    switch (index % 7) {
      case 0:
        return problem(
          'A trail is ' +
            text +
            ' km long. How much of that distance does the ' +
            col +
            ' digit represent, in kilometers?',
          [identify, worth],
          chart(digits),
        );
      case 1:
        return problem(
          'A map scale changes. The ' +
            digit +
            ' in ' +
            value +
            ' moves ' +
            jump +
            ' place' +
            (jump === 1 ? '' : 's') +
            ' to the left. What is its new value?',
          [
            step(
              'What factor multiplies its value?',
              factor,
              'Multiply by ten for each place moved to the left.',
            ),
            step(
              'Write its value in the ' + destination + ' place.',
              number(digit * factor),
              'Multiply ' + value + ' by the factor you found.',
            ),
          ],
        );
      case 2: {
        const a = number(10 * other);
        return problem(
          'In ' +
            text +
            ', how much more is the digit in the ' +
            left +
            ' place worth than the digit in the ' +
            col +
            ' place?',
          [
            step(
              'Find the value in the ' + left + ' place.',
              a,
              'Keep only the digit in the ' + left + ' column.',
            ),
            worth,
            step(
              'Subtract the smaller value from the larger one.',
              number(10 * other - digit),
              'Align the decimal points before subtracting.',
            ),
          ],
          chart(digits),
        );
      }
      case 3: {
        const part = pick(2, 9);
        return problem(
          'One stretch of road measures ' +
            first +
            ' km. A second stretch measures ' +
            number(part * digit) +
            ' km. What fraction of the first distance is the second?',
          [
            step(
              'How long is one tenth of the first stretch, in km?',
              value,
              'Move the digit one place to the right.',
            ),
            step(
              'How many of those tenths make the second stretch?',
              part,
              'Count by ' + value + ' until you reach ' + number(part * digit) + '.',
            ),
            {
              ...step(
                'Write the fraction or its decimal equivalent.',
                part + '/10',
                'Use the number you counted as the numerator over 10.',
              ),
              format: 'fraction',
            },
          ],
        );
      }
      case 4: {
        const missing = digits.slice();
        missing[level] = '?';
        const base = text.slice(0, -1);
        return problem(
          'A distance reads ' +
            base +
            '? km. Replacing the ? with zero reduces the distance by ' +
            value +
            ' km. What was the original distance?',
          [
            step('Which digit is missing?', digit, 'The missing digit has a value of ' + value + '.'),
            step(
              'Enter the full original number.',
              text,
              'Put the digit in the empty column without changing the other places.',
            ),
          ],
          chart(missing),
        );
      }
      case 5: {
        const before = number(digit * factor);
        return problem(
          'After dividing a number by ' +
            factor +
            ', the result is ' +
            value +
            '. What was the original number?',
          [
            step(
              'How many places did the digit move to the right?',
              jump,
              'Count the zeros in ' + factor + '.',
            ),
            step(
              'Undo the move and enter the starting number.',
              before,
              'Move the digit left the same number of places.',
            ),
          ],
        );
      }
      default: {
        return problem(
          'A survey lists ' +
            text +
            ' meters. Reverse the digits in the ' +
            left +
            ' and ' +
            col +
            ' places. What is the new measurement?',
          [
            identify,
            step(
              'What is the new value of the ' + digit + ' after the swap?',
              first,
              'A move one place left multiplies its value by ten.',
            ),
            step(
              'Write the new measurement.',
              number(Number(digits.join('')) + 9 * (digit - other)),
              'Keep all the other digits in their original places.',
            ),
          ],
          chart(digits),
        );
      }
    }
  }
  root.AtlasPlaceValue = { make };
  if (typeof module === 'object' && module.exports) module.exports = root.AtlasPlaceValue;
})(globalThis);
