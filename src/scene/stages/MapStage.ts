import { Color, Euler, Quaternion, Vector3 } from 'three';
import { smootherstep } from '../../lib/math';
import { color } from '../color';
import { Form, Layer, type ModelAttributes } from '../Layer';
import { MAP_IDS, type MapId } from '../models/maps';
import { turnHandle } from '../turnHandle';
import { Turntable } from '../Turntable';
import { ignoreFailure, type Frame, type Handle, type Point, type Stage, type StageContext } from './Stage';

const SIDE = 1.15;
const HOLD_TIME = 8.5; // seconds
const MORPH_TIME = 3.4;
const REVEAL_RATE = 2;
const BACKGROUNDS: Record<MapId, Color> = {
  summonersRift: color('#050d0c'),
  twistedTreeline: color('#0b0a1b'),
  howlingAbyss: color('#060c22'),
};

/** Contact: three maps from League of Legends, each flowing into the next. */
export class MapStage implements Stage {
  readonly layer = new Layer(Form.model, { pointScale: 1.3, reveal: 0 });
  readonly shot = { position: new Vector3(0, 0, 8.4), target: new Vector3(), portraitRetreat: 1.6 };
  readonly background = BACKGROUNDS.summonersRift.clone();
  readonly density = 1;
  private readonly models: (ModelAttributes | undefined)[] = MAP_IDS.map(() => undefined);
  private readonly turntable = new Turntable([-0.45, 0.5]);
  private current = 0;
  private held = 0;

  constructor() {
    this.layer.lift.set(0.25, 0.9);
  }

  load(context: StageContext): void {
    MAP_IDS.forEach((id, i) => {
      void context.load(`map/${id}`).then(({ attributes }) => {
        this.models[i] = attributes;
        context.invalidate();
      }, ignoreFailure);
    });
  }

  update({ dt, time, still, viewport }: Frame): void {
    const { layer, turntable } = this;
    layer.a = this.models[this.current] ?? null;
    if (layer.a) layer.reveal = still ? 1 : Math.min(1, layer.reveal + dt * REVEAL_RATE);
    if (still) turntable.snap();
    else {
      turntable.step(dt);
      this.cycle(dt);
    }

    const isPortrait = viewport.orientation === 'portrait';
    const size = isPortrait ? 0.72 : 1;
    const sway = still ? 0 : 0.06 * Math.sin(time * 0.12);
    layer.transform.compose(
      POSITION.set(isPortrait ? 0 : SIDE, isPortrait ? 0.7 : 0.1, 0),
      ROTATION.setFromEuler(ANGLES.set((isPortrait ? 1.02 : 0.92) + turntable.y, turntable.x + sway, 0)),
      SCALE.setScalar(size),
    );
  }

  getHandle(_point: Point, { viewport }: Frame): Handle {
    return turnHandle(this.turntable, (from, to) => ({
      dx: ((to.x - from.x) / viewport.height) * 2.2,
      dy: ((to.y - from.y) / viewport.height) * 1.6,
    }));
  }

  private cycle(dt: number): void {
    const { layer } = this;
    const next = (this.current + 1) % MAP_IDS.length;
    if (layer.b) {
      layer.blend = Math.min(1, layer.blend + dt / MORPH_TIME);
    } else if (layer.reveal === 1) {
      this.held += dt;
      if (this.held > HOLD_TIME) layer.b = this.models[next] ?? null;
    }
    this.background.lerpColors(
      BACKGROUNDS[MAP_IDS[this.current]!],
      BACKGROUNDS[MAP_IDS[next]!],
      smootherstep(layer.blend),
    );
    if (layer.blend < 1) return;
    this.current = next;
    layer.a = layer.b;
    layer.b = null;
    layer.blend = 0;
    this.held = 0;
  }
}

// Scratch objects, so that no frame has to allocate.
const POSITION = new Vector3();
const ROTATION = new Quaternion();
const ANGLES = new Euler();
const SCALE = new Vector3();
