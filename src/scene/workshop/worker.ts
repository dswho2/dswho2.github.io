import { CRAFTS, type CraftName } from './crafts';

self.onmessage = ({ data: { name, input } }: MessageEvent<{ name: CraftName; input: never }>) => {
  const result = CRAFTS[name](input);
  self.postMessage(result, { transfer: buffersIn(result) });
};

function buffersIn(value: object): ArrayBuffer[] {
  return Object.values(value).flatMap((item: unknown) => {
    if (ArrayBuffer.isView(item)) return [item.buffer as ArrayBuffer];
    return typeof item === 'object' && item !== null ? buffersIn(item) : [];
  });
}
