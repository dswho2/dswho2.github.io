import { clamp, damping } from '../lib/math';

const FRICTION = 2.8;
const FOLLOW = 24;
const MAX_SPEED = 6;
/** Seconds the pointer may rest before a release no longer counts as a throw. */
const THROW_WINDOW = 0.07;

/** A rotation that can be held, thrown and left to coast. Radians. */
export class Turntable {
  /** What is drawn. It trails the target slightly, which smooths out uneven pointer events. */
  x = 0;
  y = 0;
  targetX = 0;
  targetY = 0;
  speedX = 0;
  speedY = 0;
  isHeld = false;
  /** Seconds since it was last touched, or infinite if it never was. */
  idle = Infinity;
  private sinceMove = 0;
  private readonly tiltRange: readonly [min: number, max: number];

  constructor(tiltRange: readonly [min: number, max: number] = [0, 0]) {
    this.tiltRange = tiltRange;
  }

  hold(): void {
    this.isHeld = true;
    this.speedX = this.speedY = 0;
    this.idle = 0;
  }

  move(dx: number, dy: number, seconds: number): void {
    const y = clamp(this.targetY + dy, ...this.tiltRange);
    const limitedDy = y - this.targetY;
    this.targetX += dx;
    this.targetY = y;
    const blend = 0.35;
    this.speedX = clamp(this.speedX + (dx / seconds - this.speedX) * blend, -MAX_SPEED, MAX_SPEED);
    this.speedY = clamp(this.speedY + (limitedDy / seconds - this.speedY) * blend, -MAX_SPEED, MAX_SPEED);
    this.sinceMove = 0;
  }

  release(): void {
    this.isHeld = false;
    if (this.sinceMove > THROW_WINDOW) this.speedX = this.speedY = 0;
  }

  /** Where it will come to rest if nobody touches it. */
  get restingX(): number {
    return this.targetX + this.speedX / FRICTION;
  }

  step(dt: number): void {
    if (this.isHeld) {
      this.sinceMove += dt;
    } else {
      this.targetX += this.speedX * dt;
      this.targetY = clamp(this.targetY + this.speedY * dt, ...this.tiltRange);
      const slowdown = Math.exp(-dt * FRICTION);
      this.speedX *= slowdown;
      this.speedY *= slowdown;
      this.idle += dt;
    }
    const follow = damping(FOLLOW, dt);
    this.x += (this.targetX - this.x) * follow;
    this.y += (this.targetY - this.y) * follow;
  }

  /** Skips all easing. Used when motion is reduced. */
  snap(): void {
    this.x = this.targetX;
    this.y = this.targetY;
    this.speedX = this.speedY = 0;
  }
}
