// "People here now". Each open tab makes up a random id (never stored, never
// linked to anything) and pings while visible. The server keeps only
// id -> last-seen in memory for ~90 seconds.

import { useSyncExternalStore } from "react";

import { API_BASE_URL } from "./config";

export interface PresenceCounts {
  active: number;
  inCommunity: number;
}

const PING_MS = 45_000;
const MIN_GAP_MS = 20_000;

let counts: PresenceCounts | null = null;
let lastPingAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let subscribers = 0;
const listeners = new Set<() => void>();
const tabId = `tab_${crypto.getRandomValues(new Uint32Array(4)).reduce((acc, part) => acc + part.toString(36), "")}`.slice(0, 40);

function publish(next: PresenceCounts | null): void {
  counts = next;
  listeners.forEach((listener) => listener());
}

async function ping(leaving = false): Promise<void> {
  // Tab switches fire visibility events in bursts; one ping per window is plenty.
  if (!leaving && Date.now() - lastPingAt < MIN_GAP_MS) {
    return;
  }

  lastPingAt = Date.now();

  try {
    const response = await fetch(`${API_BASE_URL}/presence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: tabId, leaving }),
      keepalive: leaving,
    });

    if (!response.ok || leaving) {
      return;
    }

    const body = (await response.json()) as { active: number; in_community: number };

    publish({ active: body.active, inCommunity: body.in_community });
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
