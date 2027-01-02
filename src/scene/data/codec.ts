/**
 * Compact binary formats for the baked data files.
 *
 * Runs:  [value byte][varint length] repeated. For masks and map cells, which are mostly long stretches of one value.
 * Lines: [varint point count] then zigzag varint steps between points. For coastlines and borders, in 0.01 degrees
 * unless said otherwise.
 */
export type Line = [longitude: number, latitude: number][];

const UNITS_PER_DEGREE = 100;

class ByteWriter {
  readonly bytes: number[] = [];

  varint(value: number): void {
    while (value > 127) {
      this.bytes.push((value & 127) | 128);
      value >>>= 7;
    }
    this.bytes.push(value);
  }

  signed(value: number): void {
    this.varint(value < 0 ? -value * 2 - 1 : value * 2);
  }
}

class ByteReader {
  private offset = 0;
  private readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  get done(): boolean {
    return this.offset >= this.bytes.length;
  }

  byte(): number {
    return this.bytes[this.offset++]!;
  }

  varint(): number {
    let value = 0;
    for (let shift = 0; ; shift += 7) {
      const byte = this.byte();
      value |= (byte & 127) << shift;
      if (byte < 128) return value;
    }
  }

  signed(): number {
    const value = this.varint();
    return value & 1 ? -(value + 1) / 2 : value / 2;
  }
}

export function encodeRuns(values: ArrayLike<number>): Uint8Array {
  const writer = new ByteWriter();
  for (let i = 0; i < values.length; ) {
    let end = i + 1;
    while (end < values.length && values[end] === values[i]) end++;
    writer.bytes.push(values[i]!);
    writer.varint(end - i);
    i = end;
  }
  return Uint8Array.from(writer.bytes);
}

export function decodeRuns(bytes: Uint8Array, length: number): Uint8Array {
  const reader = new ByteReader(bytes);
  const values = new Uint8Array(length);
  for (let i = 0; !reader.done; ) {
    const value = reader.byte();
    const end = i + reader.varint();
    values.fill(value, i, end);
    i = end;
  }
  return values;
}

export function encodeLines(lines: Line[], unitsPerDegree = UNITS_PER_DEGREE): Uint8Array {
  const writer = new ByteWriter();
  let x = 0;
  let y = 0;
  for (const line of lines) {
    writer.varint(line.length);
    for (const [longitude, latitude] of line) {
      const nextX = Math.round(longitude * unitsPerDegree);
      const nextY = Math.round(latitude * unitsPerDegree);
      writer.signed(nextX - x);
      writer.signed(nextY - y);
      x = nextX;
      y = nextY;
    }
  }
  return Uint8Array.from(writer.bytes);
}

export function decodeLines(bytes: Uint8Array, unitsPerDegree = UNITS_PER_DEGREE): Line[] {
  const reader = new ByteReader(bytes);
  const lines: Line[] = [];
  let x = 0;
  let y = 0;
  while (!reader.done) {
    lines.push(
      Array.from({ length: reader.varint() }, () => {
        x += reader.signed();
        y += reader.signed();
        return [x / unitsPerDegree, y / unitsPerDegree];
      }),
    );
  }
  return lines;
}
