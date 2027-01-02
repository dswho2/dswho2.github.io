import { describe, expect, it } from 'vitest';
import { wrapAngle, toRadians } from '../lib/math';
import { Flight } from './flight';

const LONDON = { latitude: 51.5, longitude: -0.1 };
const TOKYO = { latitude: 35.7, longitude: 139.7 };
const flight = new Flight(LONDON, TOKYO, 0.5, (angle) => 1 + angle);

describe('the line to the city', () => {
  it('takes the shortest way', () => {
    expect(flight.angle * 3959).toBeCloseTo(5940, -2);
    expect(flight.placeAt(0.5).latitude).toBeGreaterThan(65);
  });

  it('knows when its tip gets where', () => {
    expect(flight.timeAt(0)).toBe(0.5);
    expect(flight.timeAt(1)).toBeCloseTo(flight.landing);
    for (const progress of [0.1, 0.5, 0.8]) expect(flight.progressAt(flight.timeAt(progress))).toBeCloseTo(progress);
  });

  it('is looked at from above its tip', () => {
    for (const [seconds, place] of [[0, LONDON], [99, TOKYO]] as const) {
      expect(flight.viewAt(seconds).latitude).toBeCloseTo(place.latitude);
      expect(flight.viewAt(seconds).longitude).toBeCloseTo(place.longitude);
    }
  });

  it('works for a guess right on the city', () => {
    const { latitude, longitude } = new Flight(TOKYO, TOKYO, 0, () => 1).viewAt(0.5);
    expect(latitude).toBeCloseTo(TOKYO.latitude);
    expect(longitude).toBeCloseTo(TOKYO.longitude);
  });

  it('is followed without jitter', () => {
    const frame = 1 / 60;
    for (const to of [TOKYO, { latitude: 48.9, longitude: 2.4 }, { latitude: -33.9, longitude: 151.2 }]) {
      const line = new Flight(LONDON, to, 0, (angle) => 1 + angle * 0.8);
      const views = Array.from({ length: Math.ceil(line.landing / frame) }, (_, i) => line.viewAt(i * frame).longitude);
      const moves = views.slice(1).map((longitude, i) => longitude - views[i]!);
      const changes = moves.slice(1).map((move, i) => Math.abs(move - moves[i]!));
      expect(Math.max(...changes)).toBeLessThan(0.25 * Math.max(...moves.map(Math.abs)));
    }
  });

  it.each([
    ['over the pole', { latitude: 50, longitude: 10 }, { latitude: 50, longitude: -170.5 }],
    ['past the pole', { latitude: 60, longitude: 0 }, { latitude: 55, longitude: 150 }],
    ['over the date line', { latitude: 10, longitude: 160 }, { latitude: -20, longitude: -130 }],
    ['to the other side', { latitude: -35, longitude: 20 }, { latitude: 34, longitude: -158 }],
  ])('turns the globe without a jerk %s', (_, from, to) => {
    const line = new Flight(from, to, 0, (angle) => 1 + angle * 0.8);
    const frame = 1 / 60;
    let previous = line.viewAt(0);
    let fastest = 0;
    for (let seconds = frame; seconds <= line.landing + frame; seconds += frame) {
      const view = line.viewAt(seconds);
      fastest = Math.max(fastest, Math.abs(wrapAngle(toRadians(view.longitude - previous.longitude))) / frame);
      previous = view;
    }
    expect(fastest).toBeLessThan(8);
  });
});
