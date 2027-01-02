import { expect, it } from 'vitest';
import { layOutStarLabels } from './starLabels';

const surroundings = {
  viewport: { width: 1000, height: 600, orientation: 'landscape' as const, pixelRatio: 1 },
  details: { left: 0, top: 200, width: 300, height: 300 },
  picker: { left: 0, top: 540, width: 1000, height: 60 },
};
const star = (index: number, x: number, y: number) => ({ index, x, y, width: 120 });
const layOut = (stars: ReturnType<typeof star>[], selected = 0) =>
  Object.fromEntries(layOutStarLabels(stars, selected, surroundings).map((label) => [label.index, label]));

it('keeps the name of the selected star and drops the one it covers', () => {
  const labels = layOut([star(0, 500, 300), star(1, 520, 290)]);
  expect(labels[0]!.state).toBe('named');
  expect(labels[1]!.state).toBe('dot');
});

it('flips names that would leave the screen', () => {
  expect(layOut([star(0, 950, 400)])[0]!.side).toBe('left');
});

it('hides stars behind the text and the picker, except the selected one', () => {
  const labels = layOut([star(0, 250, 300), star(1, 250, 400), star(2, 600, 535)]);
  expect(labels[0]!.state).toBe('named');
  expect(labels[1]!.state).toBe('hidden');
  expect(labels[2]!.state).toBe('hidden');
});

it('hides the selected star too when the text on a tall screen covers it', () => {
  const portrait = { ...surroundings, viewport: { ...surroundings.viewport, orientation: 'portrait' as const } };
  expect(layOutStarLabels([star(0, 250, 300)], 0, portrait)[0]!.state).toBe('hidden');
  expect(layOutStarLabels([star(0, 500, 300)], 0, portrait)[0]!.state).toBe('named');
});
