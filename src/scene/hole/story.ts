import { clamp, lerp, ramp } from '../../lib/math';
import { NOVA, SHADOW } from './constants';

/** How much faster everything runs than the times below. All of it takes 10 seconds. */
const PACE = 1.54;
// Seconds, before that.
const INFALL = 3.8;
const PRESS = 0.7;
const BIRTH = 1.9;
const STAY = 2.7;
const DRAIN = 1.3;
const BORN = INFALL + PRESS;
const LEAVES = BORN + BIRTH + STAY;
/** When the star goes off. */
const BLAST = LEAVES + DRAIN;
const END = BLAST + NOVA;
/** Labels come back this long after the blast, when the galaxy is nearly whole. */
const LABELS = 3.5;

/** One moment of the story: the galaxy falls together, becomes a black hole, and is born again in a supernova. */
export interface Moment {
  /** How far the galaxy has fallen together, 0 to 1, at a steady pace. */
  infall: number;
  /** How far what has fallen in is pressed into a point. */
  press: number;
  /** How far the black hole has grown. */
  birth: number;
  /** Its share of its final mass, which everything about it scales with. It closes again once its disc is gone. */
  mass: number;
  /** How much of its disc it has swallowed. */
  drain: number;
  /** Time since the supernova, 0 before it. */
  nova: number;
  /** The light in the middle: how strong, how wide in units of the galaxy, and how hot. */
  light: { strength: number; radius: number; heat: number };
  /** The glow of dust between the stars, and the labels. */
  haze: number;
  isOpen: boolean;
  isOver: boolean;
}

/** `seconds` count from the moment the galaxy gives in. */
export function momentAt(seconds: number): Moment {
  const age = seconds * PACE;
  const nova = Math.max(0, age - BLAST);
  const moment: Moment = {
    infall: clamp(age / INFALL),
    press: ramp(INFALL - 0.5, BORN, age),
    birth: clamp((age - BORN) / BIRTH),
    mass: 0,
    drain: clamp((age - LEAVES) / DRAIN),
    nova,
    light: { strength: 0, radius: 1, heat: 0 },
    haze: nova ? ramp(2.4, 4.8, nova) : 1 - ramp(0, INFALL * 0.45, age),
    isOpen: age < BLAST + LABELS,
    isOver: age > END,
  };
  moment.mass = (1 - (1 - clamp(moment.birth * 1.15)) ** 2.4) * (1 - ramp(0.55, 0.97, moment.drain));
  moment.light = nova ? blast(nova) : ember(age, moment);
  return moment;
}

/** What falls together heats up, shrinks to a point, and goes out behind the edge of the new black hole. */
function ember(age: number, { infall, press, mass }: Moment): Moment['light'] {
  const gathered = infall ** 2.2;
  // The hole opens inside the light, which stays around its edge until the disc has taken over.
  const out = ramp(BORN + 0.3, BORN + 1.4, age);
  // Just before the supernova a last spark is left.
  const spark = ramp(BLAST - 0.35, BLAST, age);
  return {
    strength: Math.max((gathered * (0.55 + 0.65 * press) + clamp(mass * 3)) * (1 - out), spark),
    radius: spark ? 0.05 + 0.05 * spark : Math.max((0.1 + 0.1 * gathered) * (1 - 0.45 * press), 1.3 * SHADOW * mass),
    heat: spark || lerp(0.25 + 0.75 * Math.max(press, infall ** 4 * 0.6), 0, clamp(mass * 1.5)),
  };
}

/** Brightest right away, then it fades and spreads. */
function blast(nova: number): Moment['light'] {
  return {
    strength: 2.4 * ramp(-0.02, 0.12, nova) * Math.exp(-nova * 1.9) + 0.2 * ramp(0, 0.5, nova) * (1 - ramp(1.5, 5.5, nova)),
    radius: 0.2 + 0.6 * (1 - Math.exp(-nova * 2.6)),
    heat: 1 - 0.65 * ramp(0.5, 2.6, nova),
  };
}
