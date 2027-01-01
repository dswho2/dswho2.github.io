import { Color, ColorManagement } from 'three';

// Colors in this project are written and blended as plain sRGB values, the way CSS does it. This has to run before the
// first color is made, which is why every stage gets its colors from here.
ColorManagement.enabled = false;

export const color = (hex: `#${string}`): Color => new Color(hex);
