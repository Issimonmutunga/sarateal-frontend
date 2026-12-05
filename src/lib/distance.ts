// Straight-line distances for the map: how far a place is from the person.
//
// Pure functions only, so the same code is unit-tested.

import { haversineKm } from "../engine/math";

export interface Point {
  latitude: number;
  longitude: number;
}

/**
 * Beyond this the person is not in the region the map shows, so the map
 * stays where it is instead of zooming out to fit them in.
 */
export const FAR_KM = 1500;

export function kmBetween(from: Point, to: Point): number {
  return haversineKm(from.latitude, from.longitude, to.latitude, to.longitude);
}

/** A distance the way a person would say it: no false precision. */
export function formatKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) {
    return "";
  }

  if (km < 1) {
    return "under 1 km";
  }

  if (km < 10) {
    return `${(Math.round(km * 2) / 2).toLocaleString("en-KE")} km`;
  }

  if (km < 100) {
    return `${Math.round(km)} km`;
  }

  return `${(Math.round(km / 10) * 10).toLocaleString("en-KE")} km`;
}

/** The nearest `limit` items to a point, closest first. Items without a position are left out. */
export function nearest<T>(from: Point, items: readonly T[], pointOf: (item: T) => Point | null, limit: number): Array<{ item: T; km: number }> {
  const measured: Array<{ item: T; km: number }> = [];

  for (const item of items) {
    const point = pointOf(item);

    if (point !== null) {
      measured.push({ item, km: kmBetween(from, point) });
    }
  }

  return measured.sort((a, b) => a.km - b.km).slice(0, limit);
}
