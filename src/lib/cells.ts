// Coarse map squares for "people online on the map".
//
// A person's position never leaves their device as a coordinate. It is
// snapped here to a square of the standard web-map tile grid, and only the
// square's name (a "quadkey": one digit per zoom level) is sent. A parent
// square is the same name with the last digit removed, so the server can
// merge quiet squares into bigger ones by trimming the string.
//
// Pure functions only: no browser APIs, so the same code is unit-tested.

/** Finest square a device reports: about 5 km across at the equator. */
export const CELL_FINE_ZOOM = 13;
/** "Just my county" precision: about 80 km across. */
export const CELL_COUNTY_ZOOM = 9;
/** The coarsest square the server falls back to: about 150 km. */
export const CELL_COARSE_ZOOM = 8;

export interface CellBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

const MAX_LATITUDE = 85.05112878;

function tileX(longitude: number, zoom: number): number {
  return ((longitude + 180) / 360) * 2 ** zoom;
}

function tileY(latitude: number, zoom: number): number {
  const clamped = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude));
  const radians = (clamped * Math.PI) / 180;

  return ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * 2 ** zoom;
}

function longitudeOf(x: number, zoom: number): number {
  return (x / 2 ** zoom) * 360 - 180;
}

function latitudeOf(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** zoom;

  return (180 / Math.PI) * Math.atan(Math.sinh(n));
}

function quadkey(x: number, y: number, zoom: number): string {
  let key = "";

  for (let level = zoom; level > 0; level -= 1) {
    const mask = 1 << (level - 1);

    key += String((x & mask ? 1 : 0) + (y & mask ? 2 : 0));
  }

  return key;
}

function tileOf(cell: string): { x: number; y: number; zoom: number } {
  let x = 0;
  let y = 0;

  for (const digit of cell) {
    const value = Number(digit);

    x = x * 2 + (value & 1);
    y = y * 2 + (value >> 1);
  }

  return { x, y, zoom: cell.length };
}

export function isCell(value: unknown): value is string {
  return typeof value === "string" && /^[0-3]{8,13}$/.test(value);
}

/** The square that contains a point. */
export function cellFor(latitude: number, longitude: number, zoom: number = CELL_FINE_ZOOM): string {
  const size = 2 ** zoom;
  const x = Math.min(size - 1, Math.max(0, Math.floor(tileX(longitude, zoom))));
  const y = Math.min(size - 1, Math.max(0, Math.floor(tileY(latitude, zoom))));

  return quadkey(x, y, zoom);
}

export function cellBounds(cell: string): CellBounds {
  const { x, y, zoom } = tileOf(cell);

  return {
    north: latitudeOf(y, zoom),
    south: latitudeOf(y + 1, zoom),
    west: longitudeOf(x, zoom),
    east: longitudeOf(x + 1, zoom),
  };
}

/** Rough width of a square in kilometres, for telling people how coarse it is. */
export function cellWidthKm(cell: string): number {
  const bounds = cellBounds(cell);
  const midLatitude = ((bounds.north + bounds.south) / 2) * (Math.PI / 180);

  return (bounds.east - bounds.west) * 111.32 * Math.cos(midLatitude);
}

/**
 * Keep the previous square unless the new fix is clearly outside it.
 *
 * Someone standing near an edge would otherwise flip between two squares as
 * their signal wobbles, and each flip tells an observer they are on that
 * edge. The fix has to land a quarter of a square beyond the old one before
 * the square changes.
 */
export function stickyCell(
  previous: string | null,
  latitude: number,
  longitude: number,
  zoom: number = CELL_FINE_ZOOM,
  margin = 0.25,
): string {
  if (previous === null || previous.length !== zoom) {
    return cellFor(latitude, longitude, zoom);
  }

  const { x, y } = tileOf(previous);
  const px = tileX(longitude, zoom);
  const py = tileY(latitude, zoom);
  const inside = px >= x - margin && px <= x + 1 + margin && py >= y - margin && py <= y + 1 + margin;

  return inside ? previous : cellFor(latitude, longitude, zoom);
}

function hash(text: string): number {
  let value = 0x811c9dc5;

  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }

  return value >>> 0;
}

// The R2 sequence: successive points land far from the ones before, so a
// handful of dots spreads evenly instead of clumping the way random ones do.
const R2_X = 0.7548776662466927;
const R2_Y = 0.5698402909980532;

/**
 * Where to draw `count` dots inside a square.
 *
 * Positions come from the square's name alone, never from where anyone is.
 * They are the same on every device and every refresh, so dots do not jump
 * about, and they carry exactly as much information as the count.
 */
export function dotsFor(cell: string, count: number, limit = 40): Array<[number, number]> {
  const { x, y, zoom } = tileOf(cell);
  const seed = hash(cell);
  const offsetX = (seed & 0xffff) / 0x10000;
  const offsetY = (seed >>> 16) / 0x10000;
  const inset = 0.1;
  const dots: Array<[number, number]> = [];

  for (let index = 0; index < Math.min(count, limit); index += 1) {
    const u = (offsetX + (index + 1) * R2_X) % 1;
    const v = (offsetY + (index + 1) * R2_Y) % 1;

    dots.push([
      latitudeOf(y + inset + v * (1 - 2 * inset), zoom),
      longitudeOf(x + inset + u * (1 - 2 * inset), zoom),
    ]);
  }

  return dots;
}

/**
 * Group squares for a zoomed-out map.
 *
 * A square is only worth drawing when it is at least ~64 px wide, which on
 * the web-map grid means its level is at most two above the map's zoom.
 * Finer squares are folded into the ancestor of that size and their counts
 * added. A count of 0 means "a few"; a group of only such squares stays 0.
 */
export function groupForZoom(
  cells: ReadonlyArray<{ cell: string; count: number }>,
  mapZoom: number,
): Array<{ cell: string; count: number }> {
  const level = Math.max(1, Math.floor(mapZoom) + 2);
  const groups = new Map<string, number>();

  for (const { cell, count } of cells) {
    const key = cell.length > level ? cell.slice(0, level) : cell;

    groups.set(key, (groups.get(key) ?? 0) + count);
  }

  return [...groups].map(([cell, count]) => ({ cell, count }));
}
