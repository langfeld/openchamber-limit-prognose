import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { refreshLabel } from '../src/refresh-label.js';

/** A canvas on a device whose fonts have the given characters. Every other one is drawn as the same box. */
const penWith = (glyphs) => ({
  measureText: (text) => {
    const [width, right] = glyphs[text] ?? [14, 13];
    return { width, actualBoundingBoxLeft: -1, actualBoundingBoxRight: right, actualBoundingBoxAscent: 23, actualBoundingBoxDescent: 0 };
  },
});

describe('refreshLabel', () => {
  it('shows the two arrows of the app\'s own icon where a font has them', () => {
    assert.equal(refreshLabel('Refresh', penWith({ '🗘': [28, 27], '↻': [32, 26] })), '🗘');
  });

  it('shows the plain arrow where they would be an empty box, as on Android', () => {
    assert.equal(refreshLabel('Refresh', penWith({ '↻': [32, 26] })), '↻');
  });

  it('knows a character from the box by its shape, also at the same width', () => {
    assert.equal(refreshLabel('Refresh', penWith({ '🗘': [14, 12] })), '🗘');
  });

  it('says it in words without any of them, or without a canvas', () => {
    assert.equal(refreshLabel('Refresh', penWith({})), 'Refresh');
    assert.equal(refreshLabel('Refresh', null), 'Refresh');
  });
});
