// Live community: talk only with people who are online right now.
//
// Nothing here touches IndexedDB. Room messages and private chats live in
// memory for as long as this tab is open; close it and they are gone. The
// server relays but never stores them.
//
// Private messages are end-to-end encrypted. Each session creates a fresh
// ECDH P-256 key pair (the private half can't be exported); a per-peer
// AES-GCM key is derived with HKDF, and each message is bound to its sender
// and recipient so the relay can't re-route it.

import { useSyncExternalStore } from "react";

import { liveSocketUrl } from "./api";

export interface Peer {
  id: string;
  name: string;
  key: JsonWebKey;
}

export interface ChatMessage {
  id: string;
  from: { id: string; name: string } | null;
  text: string;
  at: string;
  mine?: boolean;
  notice?: boolean;
  failed?: boolean;
}

export interface RoomSummary {
  id: string;
  label: string;
  online: number;
}

export interface JoinedRoom {
  id: string;
  label: string;
  members: Peer[];
  messages: ChatMessage[];
  unread: number;
}

export interface DirectThread {
  peer: Peer;
  online: boolean;
  messages: ChatMessage[];
  unread: number;
  safetyCode: string;
}

export type CommunityStatus = "offline" | "connecting" | "online";

export interface CommunityState {
  status: CommunityStatus;
  error: string | null;
  me: Peer | null;
  rooms: RoomSummary[];
  online: number;
  joined: Record<string, JoinedRoom>;
  threads: Record<string, DirectThread>;
  focus: string | null;
}

const MAX_MESSAGES = 200;
const PING_MS = 25_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

let state: CommunityState = {
  status: "offline",
  error: null,
  me: null,
  rooms: [],
  online: 0,
  joined: {},
  threads: {},
  focus: null,
};

const listeners = new Set<() => void>();
let socket: WebSocket | null = null;
let pinger: ReturnType<typeof setInterval> | null = null;
let keyPair: CryptoKeyPair | null = null;
let publicJwk: JsonWebKey | null = null;
const sharedKeys = new Map<string, Promise<CryptoKey>>();
const pendingDms = new Map<string, { peerId: string; messageId: string }>();
let wantedRooms: string[] = [];

function setState(update: (current: CommunityState) => CommunityState): void {
  state = update(state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useCommunity(): CommunityState {
  return useSyncExternalStore(subscribe, () => state);
}

function append(list: ChatMessage[], message: ChatMessage): ChatMessage[] {
  const next = [...list, message];

  return next.length > MAX_MESSAGES ? next.slice(next.length - MAX_MESSAGES) : next;
}

function localId(): string {
  return crypto.getRandomValues(new Uint32Array(2)).join("-");
}

// Crypto ---------------------------------------------------------------------

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text = "";

  view.forEach((byte) => {
    text += String.fromCharCode(byte);
  });

  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(text: string): Uint8Array<ArrayBuffer> {
  const base = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base + "=".repeat((4 - (base.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

async function ensureKeys(): Promise<JsonWebKey> {
  if (!keyPair || !publicJwk) {
    keyPair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"])) as CryptoKeyPair;
    const exported = await crypto.subtle.exportKey("jwk", keyPair.publicKey);

    publicJwk = { kty: exported.kty, crv: exported.crv, x: exported.x, y: exported.y };
    sharedKeys.clear();
  }

  return publicJwk;
}

function sharedKeyFor(peer: Peer): Promise<CryptoKey> {
  const cacheKey = `${peer.id}|${peer.key.x}|${peer.key.y}`;
  let cached = sharedKeys.get(cacheKey);

  if (!cached) {
    cached = (async () => {
      if (!keyPair) {
        throw new Error("Not connected.");
      }

      const theirs = await crypto.subtle.importKey(
        "jwk",
        { kty: "EC", crv: "P-256", x: peer.key.x, y: peer.key.y },
        { name: "ECDH", namedCurve: "P-256" },
        false,
        [],
      );
      const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: theirs }, keyPair.privateKey, 256);
      const hkdf = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);

      return crypto.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: encoder.encode("sarateal-dm-v1"), info: encoder.encode("aes-gcm") },
        hkdf,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
    })();
    sharedKeys.set(cacheKey, cached);
  }

  return cached;
}

export async function safetyCode(a: JsonWebKey, b: JsonWebKey): Promise<string> {
  const parts = [`${a.x}.${a.y}`, `${b.x}.${b.y}`].sort();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(parts.join("|"))));
  const groups = [];

  for (let index = 0; index < 10; index += 2) {
    groups.push(String(((digest[index] << 8) | digest[index + 1]) % 10_000).padStart(4, "0"));
  }

  return groups.join(" ");
}

// Connection -----------------------------------------------------------------

export async function goOnline(token: string, name: string): Promise<void> {
  if (socket && socket.readyState <= WebSocket.OPEN) {
    return;
  }

  setState((current) => ({ ...current, status: "connecting", error: null }));

  let key: JsonWebKey;

  try {
    key = await ensureKeys();
  } catch {
    setState((current) => ({
      ...current,
      status: "offline",
      error: "This browser can't encrypt private messages. Try an up-to-date Chrome, Firefox or Safari.",
    }));
    return;
  }

  const ws = new WebSocket(liveSocketUrl());

  socket = ws;

  ws.onopen = () => {
    ws.send(JSON.stringify({ type: "hello", token, name, key }));
  };

  ws.onmessage = (event) => {
    try {
      void handle(JSON.parse(String(event.data)));
    } catch {
      // Ignore malformed frames.
    }
  };

  ws.onclose = (event) => {
    if (socket !== ws) {
      return;
    }

    socket = null;
    stopPing();
    setState((current) => ({
      ...current,
      status: "offline",
      error:
        current.error ??
        (event.code === 4001
          ? "You went online in another tab or device."
          : event.code === 1000
            ? null
            : "Connection lost. Messages from while you were away are not kept."),
      online: 0,
      rooms: current.rooms.map((room) => ({ ...room, online: 0 })),
      threads: Object.fromEntries(
        Object.entries(current.threads).map(([id, thread]) => [id, { ...thread, online: false }]),
      ),
      joined: Object.fromEntries(
        Object.entries(current.joined).map(([id, room]) => [id, { ...room, members: [] }]),
      ),
    }));
  };
}

export function goOffline(): void {
  wantedRooms = [];

  if (socket) {
    const ws = socket;

    socket = null;
    ws.close(1000);
  }

  stopPing();
  // Leaving wipes everything: nothing outlives the session.
  keyPair = null;
  publicJwk = null;
  sharedKeys.clear();
  setState(() => ({
    status: "offline",
    error: null,
    me: null,
    rooms: [],
    online: 0,
    joined: {},
    threads: {},
    focus: null,
  }));
}

function send(payload: Record<string, unknown>): boolean {
  if (socket?.readyState !== WebSocket.OPEN) {
    return false;
  }

  socket.send(JSON.stringify(payload));

  return true;
}

function startPing(): void {
  stopPing();
  pinger = setInterval(() => send({ type: "ping" }), PING_MS);
}

function stopPing(): void {
  if (pinger) {
    clearInterval(pinger);
    pinger = null;
  }
}

// Actions --------------------------------------------------------------------

export function joinRoom(roomId: string): void {
  if (!wantedRooms.includes(roomId)) {
    wantedRooms = [...wantedRooms, roomId];
  }

  send({ type: "join", room: roomId });
  setFocus(roomId);
}

export function leaveRoom(roomId: string): void {
  wantedRooms = wantedRooms.filter((room) => room !== roomId);
  send({ type: "leave", room: roomId });
  setState((current) => {
    const joined = { ...current.joined };

    delete joined[roomId];

    return { ...current, joined, focus: current.focus === roomId ? null : current.focus };
  });
}

export function setFocus(target: string | null): void {
  setState((current) => {
    const next = { ...current, focus: target };

    if (target && current.joined[target]) {
      next.joined = { ...current.joined, [target]: { ...current.joined[target], unread: 0 } };
    }

    if (target?.startsWith("dm:")) {
      const peerId = target.slice(3);
      const thread = current.threads[peerId];

      if (thread) {
        next.threads = { ...current.threads, [peerId]: { ...thread, unread: 0 } };
      }
    }

    return next;
  });
}

export function say(roomId: string, text: string): boolean {
  return send({ type: "say", room: roomId, text });
}

export function report(roomId: string, memberId: string): void {
  send({ type: "report", room: roomId, member: memberId });
  block(memberId);
}

export function block(memberId: string): void {
  send({ type: "block", member: memberId });
  setState((current) => {
    const threads = { ...current.threads };

    delete threads[memberId];

    return {
      ...current,
      threads,
      focus: current.focus === `dm:${memberId}` ? null : current.focus,
    };
  });
}

async function threadFor(peer: Peer): Promise<DirectThread> {
  const existing = state.threads[peer.id];

  if (existing && existing.peer.key.x === peer.key.x && existing.peer.key.y === peer.key.y) {
    return { ...existing, peer, online: true };
  }

  const code = state.me ? await safetyCode(state.me.key, peer.key) : "";
  const messages = existing
    ? append(existing.messages, {
        id: localId(),
        from: null,
        text: `${peer.name} reconnected, so their safety code changed. Compare it again before sharing anything sensitive.`,
        at: new Date().toISOString(),
        notice: true,
      })
    : [];

  return { peer, online: true, messages, unread: existing?.unread ?? 0, safetyCode: code };
}

export async function openThread(peer: Peer): Promise<void> {
  const thread = await threadFor(peer);

  setState((current) => ({ ...current, threads: { ...current.threads, [peer.id]: thread } }));
  setFocus(`dm:${peer.id}`);
}

export async function sendDirect(peerId: string, text: string): Promise<boolean> {
  const thread = state.threads[peerId];
  const me = state.me;
  const clean = text.trim();

  if (!thread || !me || !clean || clean.length > 2000) {
    return false;
  }

  const key = await sharedKeyFor(thread.peer);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(`${me.id}>${peerId}`) },
    key,
    encoder.encode(JSON.stringify({ t: clean })),
  );
  const messageId = localId();
  const ref = localId();

  pendingDms.set(ref, { peerId, messageId });

  const sent = send({ type: "dm", to: peerId, iv: b64url(iv), ct: b64url(ciphertext), ref });

  setState((current) => {
    const existing = current.threads[peerId];

    if (!existing) {
      return current;
    }

    return {
      ...current,
      threads: {
        ...current.threads,
        [peerId]: {
          ...existing,
          messages: append(existing.messages, {
            id: messageId,
            from: { id: me.id, name: me.name },
            text: clean,
            at: new Date().toISOString(),
            mine: true,
            failed: !sent,
          }),
        },
      },
    };
  });

  return sent;
}

// Incoming -------------------------------------------------------------------

type Incoming = Record<string, unknown> & { type?: string };

async function handle(message: Incoming): Promise<void> {
  switch (message.type) {
    case "welcome": {
      const me = message.you as Peer;

      setState((current) => ({
        ...current,
        status: "online",
        error: null,
        me,
        rooms: (message.rooms as RoomSummary[]) ?? [],
      }));
      startPing();
      wantedRooms.forEach((room) => send({ type: "join", room }));
      // Safety codes depend on our fresh key; recompute for open threads.
      for (const thread of Object.values(state.threads)) {
        const code = await safetyCode(me.key, thread.peer.key);

        setState((current) => ({
          ...current,
          threads: { ...current.threads, [thread.peer.id]: { ...thread, safetyCode: code, online: false } },
        }));
      }
      break;
    }

    case "rooms":
      setState((current) => ({
        ...current,
        rooms: (message.rooms as RoomSummary[]) ?? current.rooms,
        online: typeof message.online === "number" ? message.online : current.online,
      }));
      break;

    case "presence": {
      const roomId = String(message.room);
      const members = (message.members as Peer[]) ?? [];

      setState((current) => ({
        ...current,
        joined: {
          ...current.joined,
          [roomId]: {
            id: roomId,
            label: String(message.label ?? roomId),
            members,
            messages: current.joined[roomId]?.messages ?? [],
            unread: 0,
          },
        },
      }));
      break;
    }

    case "joined":
    case "left": {
      const roomId = String(message.room);

      setState((current) => {
        const room = current.joined[roomId];

        if (!room) {
          return current;
        }

        const members =
          message.type === "joined"
            ? [...room.members.filter((member) => member.id !== (message.member as Peer).id), message.member as Peer]
            : room.members.filter((member) => member.id !== message.member);

        const threads = { ...current.threads };
        const arrived = message.type === "joined" ? (message.member as Peer) : null;

        // Same session key only: a new key means a new session, and
        // threadFor() handles that when they next message.
        if (arrived && threads[arrived.id] && threads[arrived.id].peer.key.x === arrived.key.x) {
          threads[arrived.id] = { ...threads[arrived.id], online: true };
        }

        if (message.type === "left" && typeof message.member === "string" && threads[message.member]) {
          const stillShared = Object.values(current.joined).some(
            (other) => other.id !== roomId && other.members.some((member) => member.id === message.member),
          );

          if (!stillShared) {
            threads[message.member] = { ...threads[message.member], online: false };
          }
        }

        return { ...current, threads, joined: { ...current.joined, [roomId]: { ...room, members } } };
      });
      break;
    }

    case "message": {
      const roomId = String(message.room);
      const from = message.from as { id: string; name: string };

      setState((current) => {
        const room = current.joined[roomId];

        if (!room) {
          return current;
        }

        const entry: ChatMessage = {
          id: String(message.id),
          from,
          text: String(message.text),
          at: String(message.at),
          mine: from.id === current.me?.id,
        };

        return {
          ...current,
          joined: {
            ...current.joined,
            [roomId]: {
              ...room,
              messages: append(room.messages, entry),
              unread: current.focus === roomId || entry.mine ? 0 : room.unread + 1,
            },
          },
        };
      });
      break;
    }

    case "notice": {
      const roomId = String(message.room);

      setState((current) => {
        const room = current.joined[roomId];

        if (!room) {
          return current;
        }

        return {
          ...current,
          joined: {
            ...current.joined,
            [roomId]: {
              ...room,
              messages: append(room.messages, {
                id: localId(),
                from: null,
                text: String(message.text),
                at: new Date().toISOString(),
                notice: true,
              }),
            },
          },
        };
      });
      break;
    }

    case "dm": {
      const peer = message.from as Peer;
      const me = state.me;

      if (!me) {
        return;
      }

      let text: string;

      try {
        const key = await sharedKeyFor(peer);
        const plain = await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: fromB64url(String(message.iv)),
            additionalData: encoder.encode(`${peer.id}>${me.id}`),
          },
          key,
          fromB64url(String(message.ct)),
        );

        text = String((JSON.parse(decoder.decode(plain)) as { t?: string }).t ?? "");
      } catch {
        text = "";
      }

      if (!text) {
        return;
      }

      const thread = await threadFor(peer);

      setState((current) => ({
        ...current,
        threads: {
          ...current.threads,
          [peer.id]: {
            ...thread,
            messages: append(thread.messages, {
              id: String(message.id),
              from: { id: peer.id, name: peer.name },
              text,
              at: String(message.at),
            }),
            unread: current.focus === `dm:${peer.id}` ? 0 : thread.unread + 1,
          },
        },
      }));
      break;
    }

    case "error": {
      const code = String(message.code);
      const text = String(message.message ?? "Something went wrong.");

      if (code === "offline") {
        markLastDmFailed();
      }

      setState((current) => ({ ...current, error: text }));
      break;
    }

    case "dm-sent":
      pendingDms.delete(String(message.ref));
      break;

    case "replaced":
      setState((current) => ({ ...current, error: "You went online in another tab or device." }));
      break;

    default:
      break;
  }
}

function markLastDmFailed(): void {
  const last = [...pendingDms.values()].pop();

  if (!last) {
    return;
  }

  pendingDms.clear();
  setState((current) => {
    const thread = current.threads[last.peerId];

    if (!thread) {
      return current;
    }

    return {
      ...current,
      threads: {
        ...current.threads,
        [last.peerId]: {
          ...thread,
          online: false,
          messages: thread.messages.map((entry) => (entry.id === last.messageId ? { ...entry, failed: true } : entry)),
        },
      },
    };
  });
}

export function clearError(): void {
  setState((current) => ({ ...current, error: null }));
}

export function roomIdFor(kind: "county" | "product", key: string | number): string {
  return `${kind}:${key}`;
}
