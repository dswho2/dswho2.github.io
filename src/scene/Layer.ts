import { Matrix4, Vector2, type BufferAttribute } from 'three';

/** The shapes the particle shader can draw. Sea and canyon are formulas, everything else is a built model. */
export const Form = { sea: 0, canyon: 1, model: 2 } as const;
export type Form = (typeof Form)[keyof typeof Form];

/** A model that is on the GPU, or on its way there. */
export interface ModelAttributes {
  points: BufferAttribute;
  colors: BufferAttribute;
}

/** One shape and how it is placed. Mirrors `struct Layer` in particles.vert.glsl, apart from the two models. */
export class Layer {
  readonly form: Form;
  readonly transform = new Matrix4();
  spin = 0;
  blend = 0;
  readonly lift = new Vector2();
  pointScale = 1;
  twinkle = 0;
  occlude = 0;
  reveal = 1;
  borders = 1;
  /** How far everything has fallen into the middle, 0 to 1. Below 0 it is flung outwards. */
  collapse = 0;

  a: ModelAttributes | null = null;
  b: ModelAttributes | null = null;

  constructor(form: Form, options: Partial<Pick<Layer, 'pointScale' | 'twinkle' | 'occlude' | 'reveal'>> = {}) {
    this.form = form;
    Object.assign(this, options);
  }
}
