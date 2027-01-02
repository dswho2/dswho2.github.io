import { expect, test } from 'vitest';
import { momentAt } from './story';

const moments = Array.from({ length: 1001 }, (_, i) => momentAt(i / 100));

test('the galaxy has fallen together before the black hole opens', () => {
  const opening = moments.find(({ birth }) => birth > 0)!;
  expect(opening).toMatchObject({ infall: 1, press: 1 });
});

test('the black hole has closed before the supernova', () => {
  const blast = moments.find(({ nova }) => nova > 0)!;
  expect(blast).toMatchObject({ birth: 1, drain: 1, mass: 0 });
});

test('the galaxy is whole again at the end, after ten seconds', () => {
  expect(momentAt(9.9).isOver).toBe(false);
  expect(momentAt(10.05)).toMatchObject({ isOver: true, isOpen: false, haze: 1 });
});
