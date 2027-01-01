import type { ModelId } from './registry';
import type { PointModel } from './PointCloud';
import type { ModelRequest, ModelResponse } from './worker';

interface Pending {
  resolve(model: PointModel): void;
  reject(error: Error): void;
}

const keyOf = ({ id, count }: ModelRequest) => `${id}:${count}`;

/** Asks the worker for models and remembers the answers. Requests are built one at a time, in the order they arrive. */
export class ModelLoader {
  private readonly worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private readonly requests = new Map<string, Promise<PointModel>>();
  private readonly pending = new Map<string, Pending>();

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<ModelResponse>) => {
      const key = keyOf(data.request);
      const entry = this.pending.get(key);
      this.pending.delete(key);
      if ('model' in data) entry?.resolve(data.model);
      else entry?.reject(new Error(data.error));
    };
    this.worker.onerror = (event) => {
      for (const entry of this.pending.values()) entry.reject(new Error(event.message || 'The model worker failed.'));
      this.pending.clear();
    };
  }

  load(id: ModelId, count: number): Promise<PointModel> {
    const request: ModelRequest = { id, count };
    const key = keyOf(request);
    const known = this.requests.get(key);
    if (known) return known;
    const answer = new Promise<PointModel>((resolve, reject) => this.pending.set(key, { resolve, reject }));
    this.requests.set(key, answer);
    this.worker.postMessage(request);
    return answer;
  }

  dispose(): void {
    this.worker.terminate();
  }
}
