// "Where am I": the person's own position, for their own eyes only.
//
// The map's locate button. The position is read on this device, held in
// memory while a map is open, and drawn on this device's map. It is never
// saved and never sent anywhere; only the on/off choice is remembered.
//
// This is not whereabouts.ts. That one is the person's choice to be counted
// in a coarse square on the map other people see. Turning this on shares
// nothing with anyone.

import { useSyncExternalStore } from "react";

import { db } from "./db";

export interface MyPosition {
  latitude: number;
  longitude: number;
  /** How far off the fix may be, in metres. */
  accuracy: number;
}

export interface MyLocation {
  /** The person asked to see where they are. */
  on: boolean;
  /** Waiting for the first fix. */
  finding: boolean;
  position: MyPosition | null;
  /** Plain-language reason it is not working, if it is not. */
  problem: string | null;
}

const KEY = "myLocation";
// Small wobbles are not worth redrawing the map for.
const MIN_MOVE_DEGREES = 0.00005;

let state: MyLocation = { on: false, finding: false, position: null, problem: null };
let watchId: number | null = null;
let openMaps = 0;
let loaded = false;
const listeners = new Set<() => void>();

function set(next: Partial<MyLocation>): void {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function forget(): void {
  void db.settings.delete(KEY).catch(() => {
    // Nothing saved.
  });
}

function stopWatching(): void {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
}

function onFix(fix: GeolocationPosition): void {
  const { latitude, longitude, accuracy } = fix.coords;
  const last = state.position;

  if (
    last !== null &&
    Math.abs(last.latitude - latitude) < MIN_MOVE_DEGREES &&
    Math.abs(last.longitude - longitude) < MIN_MOVE_DEGREES &&
    Math.abs(last.accuracy - accuracy) < 25
  ) {
    return;
  }

  set({ position: { latitude, longitude, accuracy }, finding: false, problem: null });
}

function onError(error: GeolocationPositionError): void {
  if (error.code === 1) {
    stopWatching();
    set({
      on: false,
      finding: false,
      position: null,
      problem: "Location is blocked for this site. Allow it in your browser settings, then try again.",
    });
    forget();

    return;
  }

  // No signal yet: keep listening, the next fix clears the message.
  if (state.position === null) {
    set({ finding: false, problem: "Could not find where you are yet. Check that location is switched on." });
  }
}

function startWatching(): void {
  if (watchId !== null || !state.on || openMaps === 0) {
    return;
  }

  set({ finding: state.position === null, problem: null });

  watchId = navigator.geolocation.watchPosition(onFix, onError, {
    enableHighAccuracy: true,
    timeout: 30_000,
    maximumAge: 30_000,
  });
}

/** Turn on. The browser asks for permission the first time. */
export function turnOnMyLocation(): void {
  if (!("geolocation" in navigator)) {
    set({ on: false, finding: false, problem: "This device cannot find its location." });

    return;
  }

  set({ on: true, problem: null });
  startWatching();

  void db.settings.put({ key: KEY, value: true }).catch(() => {
    // Not remembered: the person taps the button again next time.
  });
}

/** Turn off: stops looking and drops the position at once. */
export function turnOffMyLocation(): void {
  stopWatching();
  set({ on: false, finding: false, position: null, problem: null });
  forget();
}

async function load(): Promise<void> {
  if (loaded) {
    return;
  }

  loaded = true;

  try {
    const record = await db.settings.get(KEY);

    if (record?.value !== true || state.on || !("geolocation" in navigator) || !("permissions" in navigator)) {
      return;
    }

    // Pick up where the person left off only when the browser will not ask
    // again: a permission question nobody triggered would be a surprise.
    const permission = await navigator.permissions.query({ name: "geolocation" });

    if (permission.state === "granted") {
      set({ on: true });
      startWatching();
    }
  } catch {
    // No saved choice: stay off.
  }
}

/**
 * Call while a map that shows the person is on screen; call the returned
 * function when it leaves. The device only looks for its position in
 * between, so nothing runs in the background on other screens.
 */
export function openMapLocation(): () => void {
  openMaps += 1;

  if (loaded) {
    startWatching();
  } else {
    void load();
  }

  return () => {
    openMaps = Math.max(0, openMaps - 1);

    if (openMaps === 0) {
      stopWatching();
    }
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

const SERVER_STATE: MyLocation = { on: false, finding: false, position: null, problem: null };

export function useMyLocation(): MyLocation {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}
