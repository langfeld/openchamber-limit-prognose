import assert from 'node:assert/strict';
import { it } from 'node:test';

import { formatStamp } from '../src/format.js';
import { messagesFor } from '../src/i18n.js';

it('names the date of a reading once a weekday could mean another week', () => {
  const now = new Date(2026, 10, 25, 12).getTime();
  const stamp = (day, hour) => formatStamp(new Date(2026, 10, day, hour, 30).getTime(), now, messagesFor('de'));
  assert.deepEqual([stamp(25, 14), stamp(20, 14), stamp(19, 9), stamp(4, 22)], ['14:30', 'Fr., 14:30', 'Do., 19. Nov., 9:30', 'Mi., 4. Nov., 22:30']);
});
