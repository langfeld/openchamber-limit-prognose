// The refresh button in the section's header carries text only, so it shows a
// character instead of the app's icon. Which characters a device can draw
// depends on its fonts: those of Android lack the first one here.

/** The two arrows of the Usage section's refresh icon, then the plain arrow, which nearly every system has. */
const SYMBOLS = ['🗘', '↻'];
/** Never a character, so it is drawn as the box that stands for a missing one. */
const MISSING = '\u{10FFFF}';

/** The first symbol the device can draw, otherwise the word. `pen` is a 2D canvas context, null where canvases are blocked. */
export const refreshLabel = (word, pen = document.createElement('canvas').getContext('2d')) => {
  if (!pen) return word;
  pen.font = '32px sans-serif';
  const shape = (text) => {
    const size = pen.measureText(text);
    return [size.width, size.actualBoundingBoxLeft, size.actualBoundingBoxRight, size.actualBoundingBoxAscent, size.actualBoundingBoxDescent].join();
  };
  const box = shape(MISSING);
  return SYMBOLS.find((symbol) => shape(symbol) !== box) ?? word;
};
