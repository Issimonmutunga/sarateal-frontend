// The person's choice about appearing on the "people online" map.
//
// Off unless they turn it on. When on, the device looks up its position
// once, snaps it to a coarse map square (cells.ts) and remembers only the
// square's name. Coordinates are never stored and never sent. The position
// is not followed: it is looked up again only when the person asks.

import { useSyncExternalStore } from "react";

import { CELL_COUNTY_ZOOM, CELL_FINE_ZOOM, isCell, stickyCell } from "./cells";
import { db } from "./db";
import { setSharedCell } from "./presence";

export type WhereaboutsMode = "off" | "near" | "wide";

export interface Whereabouts {
  mode: WhereaboutsMode;
  /** The square being shared, or null when off. */
  cell: string | null;
  busy: boolean;
  /** Plain-language reason the last attempt failed, if it did. */
  problem: string | null;
}

const KEY = "whereabouts";
const ZOOM: Record<Exclude<WhereaboutsMode, "off">, number> = { near: CELL_FINE_ZOOM, wide: CELL_COUNTY_ZOOM };

let state: Whereabouts = { mode: "off", cell: null, busy: false, problem: null };
let loaded = false;
const listeners = new Set<() => void>();

function set(next: Partial<Whereabouts>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

async function load(): Promise<void> {
  if (loaded) {
    return;
  }

  loaded = true;

  try {
    const record = await db.settings.get(KEY);
    const saved = record?.value as { mode?: unknown; cell?: unknown } | undefined;

    if (saved && (saved.mode === "near" || saved.mode === "wide") && isCell(saved.cell) && state.mode === "off") {
      set({ mode: saved.mode, cell: saved.cell });
      setSharedCell(saved.cell);
    }
  } catch {
    // No saved choice: stay off.
  }
}

function locate(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("unsupported"));
      return;
    }

    // Low accuracy on purpose: a rough fix is all a 5 km square needs, and
    // it is quicker and easier on the battery.
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 20_000,
      maximumAge: 10 * 60_000,
    });
  });
}

function explain(error: unknown): string {
  const code = (error as GeolocationPositionError | undefined)?.code;

  if (code === 1) {
    return "Location is blocked for this site. Allow it in your browser settings, then try again.";
  }

  if (error instanceof Error && error.message === "unsupported") {
    return "This device cannot share a location.";
  }

  return "Could not find your location. Check that location is switched on, then try again.";
}

/** Turn on, or look the position up again. Asks the browser for permission. */
export async function showMeOnMap(mode: Exclude<WhereaboutsMode, "off">): Promise<void> {
  if (state.busy) {
    return;
  }

  set({ busy: true, problem: null });

  try {
    const position = await locate();
    const cell = stickyCell(state.cell, position.coords.latitude, position.coords.longitude, ZOOM[mode]);

    set({ mode, cell, busy: false });
    setSharedCell(cell);
    await db.settings.put({ key: KEY, value: { mode, cell } });
  } catch (error) {
    set({ busy: false, problem: explain(error) });
  }
}

/** Turn off: leaves the map at once and forgets the square. */
export async function hideMeFromMap(): Promise<void> {
  set({ mode: "off", cell: null, busy: false, problem: null });
  setSharedCell(null);

  try {
    await db.settings.delete(KEY);
  } catch {
    // Nothing saved.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  void load();

  return () => {
    listeners.delete(listener);
  };
}

const SERVER_STATE: Whereabouts = { mode: "off", cell: null, busy: false, problem: null };

export function useWhereabouts(): Whereabouts {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

/** Restore a saved choice when the app opens, before any map is on screen. */
export function restoreWhereabouts(): void {
  void load();
}
