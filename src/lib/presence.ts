// "People here now". Each open tab makes up a random id (never stored, never
// linked to anything) and pings while visible. The server keeps only
// id -> last-seen in memory for ~90 seconds.
//
// If, and only if, the person chose to appear on the map, the ping also
// carries the name of a coarse map square (see cells.ts): never coordinates.

import { useSyncExternalStore } from "react";

import { isCell } from "./cells";
import { API_BASE_URL } from "./config";

export interface PresenceCounts {
  active: number;
  inCommunity: number;
}

/** One published map square and roughly how many people are in it. */
export interface PeopleCell {
  cell: string;
  /** 0 means "a few": too few to say a number. */
  count: number;
}

const PING_MS = 45_000;
const MIN_GAP_MS = 20_000;

let counts: PresenceCounts | null = null;
let people: PeopleCell[] = [];
let sharedCell: string | null = null;
let mapWatchers = 0;
let lastPingAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let subscribers = 0;
const listeners = new Set<() => void>();
const tabId = `tab_${crypto.getRandomValues(new Uint32Array(4)).reduce((acc, part) => acc + part.toString(36), "")}`.slice(0, 40);

function publish(next: PresenceCounts | null, cells?: PeopleCell[]): void {
  counts = next;

  if (cells) {
    people = cells;
  }

  listeners.forEach((listener) => listener());
}

function readCells(raw: unknown): PeopleCell[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const cells: PeopleCell[] = [];

  for (const entry of raw) {
    if (Array.isArray(entry) && typeof entry[0] === "string" && /^[0-3]{1,13}$/.test(entry[0]) && Number.isFinite(entry[1])) {
      cells.push({ cell: entry[0], count: Math.max(0, Math.round(entry[1] as number)) });
    }
  }

  return cells;
}

async function ping(leaving = false, force = false): Promise<void> {
  // Tab switches fire visibility events in bursts; one ping per window is plenty.
  if (!leaving && !force && Date.now() - lastPingAt < MIN_GAP_MS) {
    return;
  }

  lastPingAt = Date.now();

  try {
    const response = await fetch(`${API_BASE_URL}/presence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: tabId,
        leaving,
        ...(sharedCell && !leaving ? { cell: sharedCell } : {}),
        ...(mapWatchers > 0 && !leaving ? { want_cells: true } : {}),
      }),
      keepalive: leaving,
      signal: leaving ? undefined : AbortSignal.timeout(15_000),
    });

    if (!response.ok || leaving) {
      return;
    }

    const body = (await response.json()) as { active: number; in_community: number; cells?: unknown };

    publish({ active: body.active, inCommunity: body.in_community }, body.cells === undefined ? undefined : readCells(body.cells));
  } catch {
    // Server asleep or offline: keep the last known numbers.
  }
}

function onVisibility(): void {
  if (document.visibilityState === "visible") {
    void ping();
  }
}

function onLeave(): void {
  void ping(true);
}

function start(): void {
  void ping();
  timer = setInterval(() => {
    if (document.visibilityState === "visible") {
      void ping();
    }
  }, PING_MS);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onLeave);
}

function stop(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }

  document.removeEventListener("visibilitychange", onVisibility);
  window.removeEventListener("pagehide", onLeave);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  subscribers += 1;

  if (subscribers === 1) {
    start();
  }

  return () => {
    listeners.delete(listener);
    subscribers -= 1;

    if (subscribers === 0) {
      stop();
    }
  };
}

export function usePresence(): PresenceCounts | null {
  return useSyncExternalStore(subscribe, () => counts, () => null);
}

/**
 * Start or stop appearing on the map. `null` takes this tab off it at once.
 * Only ever called with a square name the person agreed to share.
 */
export function setSharedCell(cell: string | null): void {
  const next = cell !== null && isCell(cell) ? cell : null;

  if (next === sharedCell) {
    return;
  }

  sharedCell = next;

  if (subscribers > 0) {
    void ping(false, true);
  }
}

function subscribeMap(listener: () => void): () => void {
  mapWatchers += 1;

  const unsubscribe = subscribe(listener);

  if (mapWatchers === 1) {
    // The regular ping may have just gone out without asking for squares.
    void ping(false, true);
  }

  return () => {
    mapWatchers -= 1;
    unsubscribe();
  };
}

/** Squares with people in them, for a map that is on screen. */
export function usePeopleCells(): PeopleCell[] {
  return useSyncExternalStore(subscribeMap, () => people, () => EMPTY);
}

const EMPTY: PeopleCell[] = [];
