import type { CraftInput, CraftName, CraftResult } from './crafts';

/** Builds something in a worker of its own, which closes when it is done. */
export function craft<K extends CraftName>(name: K, input: CraftInput<K>): Promise<CraftResult<K>> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<CraftResult<K>>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<CraftResult<K>>) => resolve(data);
    worker.onerror = (event) => reject(new Error(event.message || `Could not build the ${name}.`));
    worker.postMessage({ name, input });
  }).finally(() => worker.terminate());
}
