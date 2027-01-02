import { clamp, toDegrees, toRadians } from '../../lib/math';
import { decodeLines, type Line } from '../../scene/data/codec';
import type { Place } from '../../scene/models/earth';
import { countryNameOf, type City } from '../cities';

/** The table of contents of `world.bin`. Made by `scripts/build-world-data.mjs`. */
export interface AtlasTable {
  /** In bytes, in this order. */
  sizes: { borders: number; seas: number; islands: number; lakes: number };
  /** Each ring is a list of borders, with `~index` for one that runs the other way. */
  countries: { name: string; rings: number[][] }[];
  /** With the number of rings of each. Small seas come before the oceans around them. */
  seas: { name: string; rings: number }[];
}

/** A closed line around a piece of land or water. Past the date line its longitudes run on beyond 180. */
interface Ring {
  line: Line;
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface Region {
  name: string;
  isLand: boolean;
  /** The largest piece of a country first. */
  rings: readonly Ring[];
}

/** A country on the way from one place to another. */
export interface Crossing {
  country: Region;
  /** Where the way enters it, and how far along that is, from 0 to 1. */
  at: Place;
  progress: number;
}

const ROUTE_STEP = 0.2; // degrees
/** A tap just off the coast still means that country, up to 25 miles. In steps, because an island can be smaller than one. */
const COAST_REACH = [0.05, 0.1, 0.18, 0.36]; // degrees
const DIRECTIONS = 12;

/** What is where on the map. */
export class Atlas {
  readonly countries: readonly Region[];
  /** The lines between land and sea. Islands of a single country are closed, others come in pieces. */
  readonly coasts: readonly Line[];
  readonly islands: readonly Line[];
  /** Shores of lakes, and of the islands in them. */
  readonly lakes: readonly Line[];
  private readonly seas: readonly Region[];

  constructor(bytes: Uint8Array, { sizes, countries, seas }: AtlasTable) {
    let offset = 0;
    const read = (size: number, unitsPerDegree?: number) => decodeLines(bytes.subarray(offset, (offset += size)), unitsPerDegree);
    const borders = read(sizes.borders);
    const seaRings = read(sizes.seas, 5);
    this.islands = read(sizes.islands, 500);
    this.lakes = read(sizes.lakes);

    const uses = new Uint8Array(borders.length);
    this.countries = countries.map(({ name, rings }) => ({
      name,
      isLand: true,
      rings: rings
        .map((pieces) => {
          for (const piece of pieces) uses[piece < 0 ? ~piece : piece]!++;
          return toRing(joinBorders(borders, pieces));
        })
        .sort((a, b) => extent(b) - extent(a)),
    }));
    // A border with a country on one side only has water on the other.
    this.coasts = borders.filter((_, i) => uses[i] === 1);

    let next = 0;
    this.seas = seas.map(({ name, rings }) => ({
      name,
      isLand: false,
      rings: seaRings.slice(next, (next += rings)).map(toRing),
    }));
  }

  countryOf(city: City): Region {
    const name = countryNameOf(city);
    const country = this.countries.find((candidate) => candidate.name === name);
    if (!country) throw new Error(`${name} is not on the map.`);
    return country;
  }

  /** The country or the sea at a place, or null far out where the map has no name. */
  regionAt(place: Place): Region | null {
    // The ring around Antarctica does not close at the pole.
    if (place.latitude < -84) return this.countries.find(({ name }) => name === 'Antarctica') ?? null;
    return this.countryAt(place) ?? this.countryNear(place) ?? this.seas.find((sea) => contains(sea, place)) ?? null;
  }

  /** The countries on the shortest way between two places, in order. */
  route(from: Place, to: Place): Crossing[] {
    const crossings = new Map<Region, Crossing>();
    const a = toVector(from);
    const b = toVector(to);
    const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
    const steps = Math.max(2, Math.ceil(toDegrees(angle) / ROUTE_STEP));
    let current: Region | undefined;
    for (let i = 0; i <= steps; i++) {
      const progress = i / steps;
      const [p, q] = [Math.sin((1 - progress) * angle), Math.sin(progress * angle)];
      const at = toPlace([a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]);
      if (!current || !contains(current, at)) current = this.countryAt(at);
      if (current && !crossings.has(current)) crossings.set(current, { country: current, at, progress });
    }
    return [...crossings.values()];
  }

  private countryAt(place: Place): Region | undefined {
    return this.countries.find((country) => contains(country, place));
  }

  private countryNear({ latitude, longitude }: Place): Region | undefined {
    const squeeze = Math.max(0.1, Math.cos(toRadians(latitude)));
    for (const reach of COAST_REACH) {
      for (let i = 0; i < DIRECTIONS; i++) {
        const angle = (i / DIRECTIONS) * 2 * Math.PI;
        const country = this.countryAt({
          latitude: latitude + Math.sin(angle) * reach,
          longitude: longitude + (Math.cos(angle) * reach) / squeeze,
        });
        if (country) return country;
      }
    }
    return undefined;
  }
}

function joinBorders(borders: readonly Line[], pieces: readonly number[]): Line {
  return pieces.flatMap((piece, i) => {
    const line = piece < 0 ? [...borders[~piece]!].reverse() : borders[piece]!;
    // Each piece starts where the one before it ended.
    return i ? line.slice(1) : line;
  });
}

function toRing(closed: Line): Ring {
  const line: Line = [];
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  let previous = closed[0]![0];
  for (const [longitude, latitude] of closed) {
    const x = longitude - 360 * Math.round((longitude - previous) / 360);
    previous = x;
    line.push([x, latitude]);
    west = Math.min(west, x);
    east = Math.max(east, x);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }
  return { line, west, south, east, north };
}

/** Counts how often a line to the west crosses the rings. Inside a hole that is an even number. */
function contains({ rings }: Region, { latitude, longitude }: Place): boolean {
  let isInside = false;
  // Rings run on past the date line, so the same place can be one turn further.
  for (const x of [longitude, longitude - 360, longitude + 360]) {
    for (const { line, west, south, east, north } of rings) {
      if (x < west || x > east || latitude < south || latitude > north) continue;
      let [x0, y0] = line.at(-1)!;
      for (const [x1, y1] of line) {
        if (y0 > latitude !== y1 > latitude && x < ((x0 - x1) * (latitude - y1)) / (y0 - y1) + x1) isInside = !isInside;
        x0 = x1;
        y0 = y1;
      }
    }
  }
  return isInside;
}

type Vector = [x: number, y: number, z: number];

function toVector({ latitude, longitude }: Place): Vector {
  const [phi, lambda] = [toRadians(latitude), toRadians(longitude)];
  return [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
}

const toPlace = ([x, y, z]: Vector): Place => ({
  latitude: toDegrees(Math.atan2(z, Math.hypot(x, y))),
  longitude: toDegrees(Math.atan2(y, x)),
});

/** Roughly how much of the globe it takes up. */
const extent = ({ west, south, east, north }: Ring): number =>
  (east - west) * Math.cos(toRadians((south + north) / 2)) * (north - south);

/** The middle of the largest piece of a country, where its name goes, and how wide that piece is in radians. */
export function nameSpot(country: Region): { place: Place; width: number } {
  const { line, west, east } = country.rings[0]!;
  let area = 0;
  let x = 0;
  let y = 0;
  line.slice(1).forEach(([x1, y1], i) => {
    const [x0, y0] = line[i]!;
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    x += (x0 + x1) * cross;
    y += (y0 + y1) * cross;
  });
  const [longitude, latitude] = area ? [x / 3 / area, y / 3 / area] : line[0]!;
  const width = toRadians(east - west) * Math.cos(toRadians(latitude));
  return { place: { latitude, longitude }, width: Math.min(1.6, width) };
}

const PLURAL = /^(United|Netherlands|Philippines|Bahamas|Maldives|Republic|DR |Central African|Dominican Rep|Isle|Gambia|Vatican)|Islands$|Territory$|Lands$|Glacier$/;
const SEA_WITHOUT_ARTICLE = /(Bay|Hai|Inlet|Sound)$/;

/** "You guessed Libya", but "You guessed the Indian Ocean". */
export function inSentence(region: Region | null): string {
  if (!region) return 'the open sea';
  const { name, isLand } = region;
  return (isLand ? PLURAL.test(name) : !SEA_WITHOUT_ARTICLE.test(name)) ? `the ${name}` : name;
}
