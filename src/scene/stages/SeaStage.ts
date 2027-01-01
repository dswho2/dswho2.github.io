import { Vector3 } from 'three';
import { color } from '../color';
import { Form, Layer } from '../Layer';
import type { Stage } from './Stage';

/** The opening: a slow swell of embers. Its colors also live here, because the shader draws it from scratch. */
export class SeaStage implements Stage {
  readonly layer = new Layer(Form.sea);
  readonly shot = { position: new Vector3(0, 1.25, 8), target: new Vector3(0, 0.1, 0), portraitRetreat: 1.6 };
  readonly background = color('#1a060b');
  readonly density = 1;
  readonly palette = { low: color('#a31d30'), middle: color('#ff6a47'), high: color('#ffe3cf') };

  update(): void {
    // The shader moves the water.
  }
}
