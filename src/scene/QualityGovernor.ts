export interface Quality {
  /** Upper limit for device pixels per CSS pixel. */
  pixelRatio: number;
  /** Share of the points that are drawn. */
  share: number;
}

const LEVELS: readonly Quality[] = [
  { pixelRatio: 2, share: 1 },
  { pixelRatio: 1.5, share: 1 },
  { pixelRatio: 1, share: 1 },
  { pixelRatio: 1, share: 0.6 },
  { pixelRatio: 1, share: 0.35 },
];
const SLOW_FRAME = 0.021; // seconds
const SLOW_SHARE = 0.6;
const WARM_UP = 4; // seconds that loading may make frames slow
const SETTLE = 2.5; // seconds to judge a level before leaving it

/** Lowers the quality one step at a time when most frames run late. It never raises it again, to avoid flickering. */
export class QualityGovernor {
  private level: number;
  private lateness = 0;
  private sinceChange = SETTLE - WARM_UP;

  constructor(devicePixelRatio: number) {
    // Skips levels that would change nothing on this screen.
    const next = LEVELS.findIndex(({ pixelRatio }) => pixelRatio < devicePixelRatio);
    this.level = next < 0 ? 2 : Math.max(0, next - 1);
  }

  get quality(): Quality {
    return LEVELS[this.level]!;
  }

  /** Takes the length of a frame in seconds. Returns true when the quality has just changed. */
  sample(frame: number): boolean {
    this.sinceChange += frame;
    this.lateness += ((frame > SLOW_FRAME ? 1 : 0) - this.lateness) * 0.04;
    if (this.sinceChange < SETTLE || this.lateness < SLOW_SHARE || this.level === LEVELS.length - 1) return false;
    this.level++;
    this.lateness = 0;
    this.sinceChange = 0;
    return true;
  }
}
