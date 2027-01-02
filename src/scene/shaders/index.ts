import canyon from './canyon.glsl?raw';
import fold from './fold.glsl?raw';
import hole from './hole.glsl?raw';
import hidden from './hidden.glsl?raw';
import model from './model.glsl?raw';
import sea from './sea.glsl?raw';
import sombrero from './sombrero.glsl?raw';
import water from './water.glsl?raw';

const PARTS: Record<string, string> = { canyon, fold, hidden, hole, model, sea, sombrero, water };

/** Fills in `#include <name>` lines, also inside the parts themselves. */
export const withParts = (source: string): string =>
  source.replace(/#include <(\w+)>/g, (line, name: string) => (PARTS[name] ? withParts(PARTS[name]) : line));
