import { decodeLines, type Line } from '../scene/data/codec';
import dataUrl from './data/countries.bin?url';
import table from './data/countries.json';
import type { City } from './cities';

const byCity: Record<string, number> = table.byCity;
let file: Promise<Uint8Array> | null = null;

async function download(): Promise<Uint8Array> {
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error(`Could not load ${dataUrl}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** The border of the country a city is in. All countries are in one small file, loaded once. */
export async function countryOutline({ name }: City): Promise<Line[]> {
  const bytes = await (file ??= download());
  const country = byCity[name]!;
  return decodeLines(bytes.subarray(table.starts[country], table.starts[country + 1]));
}
