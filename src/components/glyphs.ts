/**
 * A stretchable alphabet. Each letter is a center line drawn to fill any box at a constant stroke, so stems keep their
 * weight however wide the letter gets. Diagonals overshoot the box, and the svg around each letter clips them flat.
 * Covers A to Z, digits, period and hyphen. Anything else is left blank.
 */

const NATURAL_WIDTH: Record<string, number> = {
  I: 0.4, ' ': 0.34, M: 1.3, W: 1.35, J: 0.85, L: 0.85, 1: 0.45, '.': 0.3, '-': 0.5,
};

/** Stroke weight as a share of the width. Busy letters need thinner strokes to stay open when they are narrow. */
const STROKE_LIMIT: Record<string, number> = {
  I: 1, 1: 1, '.': 1, M: 0.22, W: 0.22, A: 0.28, K: 0.28, N: 0.28, R: 0.28, X: 0.28,
};
const MAX_WEIGHT = 0.2; // share of the letter height

export const naturalWidth = (letter: string): number => NATURAL_WIDTH[letter] ?? 1;

export const strokeWidth = (letter: string, width: number, height: number): number =>
  Math.min(height * MAX_WEIGHT, width * (STROKE_LIMIT[letter] ?? 0.345));

export function glyphPath(letter: string, width: number, height: number, stroke: number): string {
  const half = stroke / 2;
  const left = half;
  const right = Math.max(half, width - half);
  const top = half;
  const bottom = height - half;
  const middle = height / 2;
  const center = width / 2;
  const slant = half * 1.12;

  const limit = (...sizes: number[]) => Math.max(1, Math.min(...sizes));
  const wideCurve = limit((right - left) * 0.95, (bottom - top) / 2, height * 0.38);
  const smallCurve = limit((right - left) / 2, (middle - top) / 2);
  const curve = limit((right - left) / 2, (bottom - top) / 2, height * 0.38);

  const arc = (radius: number, sweep: 0 | 1, x: number, y: number) => `A${radius} ${radius} 0 0 ${sweep} ${x} ${y}`;
  /** A straight line, run past both ends. */
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const length = Math.hypot(x1 - x0, y1 - y0) || 1;
    const dx = ((x1 - x0) / length) * stroke * 1.5;
    const dy = ((y1 - y0) / length) * stroke * 1.5;
    return `M${x0 - dx} ${y0 - dy}L${x1 + dx} ${y1 + dy}`;
  };
  const bowl = (from: number, to: number) => {
    const radius = limit(right - left - half * 0.95, (to - from) / 2);
    return `M0 ${from}H${right - radius}${arc(radius, 1, right, from + radius)}V${to - radius}${arc(radius, 1, right - radius, to)}H0`;
  };
  const bar = (y: number, to = width) => `M0 ${y}H${to}`;
  const leftStem = `M${left} 0V${height}`;
  const rightStem = `M${right} 0V${height}`;
  const ring =
    `M${left + curve} ${top}H${right - curve}${arc(curve, 1, right, top + curve)}V${bottom - curve}` +
    `${arc(curve, 1, right - curve, bottom)}H${left + curve}${arc(curve, 1, left, bottom - curve)}V${top + curve}` +
    `${arc(curve, 1, left + curve, top)}Z`;
  const openRing =
    `M${width} ${top}H${left + wideCurve}${arc(wideCurve, 0, left, top + wideCurve)}V${bottom - wideCurve}` +
    `${arc(wideCurve, 0, left + wideCurve, bottom)}`;

  switch (letter) {
    case 'A':
      return line(slant, height, center, 0) + line(width - slant, height, center, 0) + `M${width * 0.25} ${height * 0.7}H${width * 0.75}`;
    case 'B':
      return leftStem + bowl(top, middle) + bowl(middle, bottom);
    case 'C':
      return `${openRing}H${width}`;
    case 'D':
      return leftStem + bowl(top, bottom);
    case 'E':
      return leftStem + bar(top) + bar(middle, width * 0.93) + bar(bottom);
    case 'F':
      return leftStem + bar(top) + bar(middle, width * 0.9);
    case 'G':
      return `${openRing}H${right}V${middle}H${width * 0.52}`;
    case 'H':
      return `${leftStem}${rightStem}M${left} ${middle}H${right}`;
    case 'I':
    case '1':
      return `M${center} 0V${height}`;
    case 'J':
      return `M${right} 0V${bottom - curve}${arc(curve, 1, right - curve, bottom)}H${left + curve}${arc(curve, 1, left, bottom - curve)}V${height * 0.62}`;
    case 'K':
      return leftStem + line(left, height * 0.6, width - slant, 0) + line(width * 0.42, height * 0.42, width - slant, height);
    case 'L':
      return leftStem + bar(bottom);
    case 'M':
      return `${leftStem}${rightStem}M${left} ${-stroke * 0.2}L${center} ${height * 0.72}L${right} ${-stroke * 0.2}`;
    case 'N':
      return leftStem + rightStem + line(slant, 0, width - slant, height);
    case 'O':
    case '0':
      return ring;
    case 'P':
      return leftStem + bowl(top, height * 0.6);
    case 'Q':
      return ring + line(width * 0.6, height * 0.66, width - half, height);
    case 'R':
      return leftStem + bowl(top, height * 0.56) + line(width * 0.45, height * 0.56, width - slant, height);
    case 'S':
    case '5':
      return (
        `M${width} ${top}H${left + smallCurve}${arc(smallCurve, 0, left, top + smallCurve)}V${middle - smallCurve}` +
        `${arc(smallCurve, 0, left + smallCurve, middle)}H${right - smallCurve}${arc(smallCurve, 1, right, middle + smallCurve)}` +
        `V${bottom - smallCurve}${arc(smallCurve, 1, right - smallCurve, bottom)}H0`
      );
    case 'T':
      return `${bar(top)}M${center} 0V${height}`;
    case 'U':
      return `M${left} 0V${bottom - curve}${arc(curve, 0, left + curve, bottom)}H${right - curve}${arc(curve, 0, right, bottom - curve)}V0`;
    case 'V':
      return line(slant, 0, center, height) + line(width - slant, 0, center, height);
    case 'W':
      return (
        line(slant, 0, width * 0.29, height) +
        line(width * 0.29, height, center, 0) +
        line(center, 0, width * 0.71, height) +
        line(width * 0.71, height, width - slant, 0)
      );
    case 'X':
      return line(slant, 0, width - slant, height) + line(width - slant, 0, slant, height);
    case 'Y':
      return line(slant, 0, center, height * 0.56) + line(width - slant, 0, center, height * 0.56) + `M${center} ${height * 0.5}V${height}`;
    case 'Z':
      return bar(top) + bar(bottom) + line(width - slant, top, slant, bottom);
    case '2':
      return (
        `M0 ${top}H${right - smallCurve}${arc(smallCurve, 1, right, top + smallCurve)}V${middle - smallCurve}` +
        `${arc(smallCurve, 1, right - smallCurve, middle)}H${left + smallCurve}${arc(smallCurve, 0, left, middle + smallCurve)}V${bottom}H${width}`
      );
    case '3':
      return bowl(top, middle) + bowl(middle, bottom);
    case '4':
      return `M${left} 0V${middle}H${right}${rightStem}`;
    case '6':
    case '8':
    case '9':
      return `${ring}M${left} ${middle}H${right}`;
    case '7':
      return bar(top) + line(width - slant, top, width * 0.35, height);
    case '.':
      return bar(bottom);
    case '-':
      return bar(middle);
    default:
      return '';
  }
}
