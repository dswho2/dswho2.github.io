import { buildModel, type ModelId } from './registry';
import type { PointModel } from './PointCloud';

export interface ModelRequest {
  id: ModelId;
  count: number;
}
export type ModelResponse = { request: ModelRequest } & ({ model: PointModel } | { error: string });

self.onmessage = async ({ data: request }: MessageEvent<ModelRequest>) => {
  let response: ModelResponse;
  try {
    response = { request, model: await buildModel(request.id, request.count) };
  } catch (error) {
    response = { request, error: String(error) };
  }
  const transfer = 'model' in response ? [response.model.positions.buffer, response.model.colors.buffer] : [];
  self.postMessage(response, { transfer });
};
