import { glyphPath, naturalWidth, strokeWidth } from './glyphs';

const SVG = 'http://www.w3.org/2000/svg';
/** How narrow letters far from the attention point get, and how much wider the ones next to it. */
const REST = 0.45;
const PULL = 1.75;
const EASE = 0.08;

interface Letter {
  character: string;
  frame: SVGSVGElement;
  path: SVGPathElement;
  width: number;
}

/** One line of text that always fills its svg. Letters near an attention point widen and the others make room. */
export class StretchLine {
  private readonly letters: Letter[];
  private readonly svg: SVGSVGElement;
  private width = 0;
  private height = 0;

  constructor(svg: SVGSVGElement, text: string) {
    this.svg = svg;
    this.letters = [...text.toUpperCase()].map((character) => {
      const frame = document.createElementNS(SVG, 'svg');
      const path = document.createElementNS(SVG, 'path');
      frame.setAttribute('overflow', 'hidden');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      frame.append(path);
      return { character, frame, path, width: 0 };
    });
    svg.replaceChildren(...this.letters.map(({ frame }) => frame));
    this.measure();
  }

  measure(): void {
    this.width = this.svg.clientWidth;
    this.height = this.svg.clientHeight;
    for (const letter of this.letters) letter.width = 0;
  }

  /** `attention` runs from 0 at the left edge to 1 at the right, or is null for evenly spaced letters. */
  draw(attention: number | null): void {
    const { letters, width, height } = this;
    if (!width || !height) return;
    const gap = Math.max(1, width * 0.0085 * Math.min(1, 7 / letters.length));
    const available = width - gap * (letters.length - 1);
    const even = available / letters.length;
    const reach = width * 0.2 + even * 0.4;

    let x = 0;
    const weights = letters.map((letter) => {
      const current = letter.width || even;
      const center = x + current / 2;
      x += current + gap;
      if (attention === null) return naturalWidth(letter.character);
      const distance = (attention * width - center) / reach;
      return naturalWidth(letter.character) * (REST + PULL * Math.exp(-distance * distance));
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);

    x = 0;
    letters.forEach((letter, i) => {
      const goal = (weights[i]! / total) * available;
      letter.width = letter.width ? letter.width + (goal - letter.width) * EASE : goal;
      const letterWidth = Math.max(1, letter.width);
      const stroke = strokeWidth(letter.character, letterWidth, height);
      letter.frame.setAttribute('x', x.toFixed(2));
      letter.frame.setAttribute('width', letterWidth.toFixed(2));
      letter.frame.setAttribute('height', String(height));
      letter.path.setAttribute('stroke-width', stroke.toFixed(2));
      letter.path.setAttribute('d', glyphPath(letter.character, letterWidth, height, stroke));
      x += letterWidth + gap;
    });
  }
}
