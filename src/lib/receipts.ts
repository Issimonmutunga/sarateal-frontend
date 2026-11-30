// Signed receipts for records that stay in this browser.
//
// When you're signed in, each new supply / demand / price record is sent to
// the server once as canonical JSON. The server checks it against reference
// data and plausibility bounds and signs a receipt binding the record's
// SHA-256, your member pseudonym and the time. Nothing is stored server-side.
//
// Later, anyone with the published public key can tell whether a record still
// matches its receipt (verified), was edited afterwards (changed), or was never
// attested (unsigned).

import { useEffect, useState } from "react";

import { useLiveDexie } from "../hooks/useDexie";
import { fetchFromApi, postToApi } from "./api";
import { db, type DemandRecord, type PriceRecord, type ReceiptRecord, type SupplyRecord } from "./db";
import { getSession } from "./session";

export type ReceiptKind = "supply" | "demand" | "price";

export type ReceiptStatus =
  | { state: "verified"; issuedAt: string; member: string }
  | { state: "changed"; issuedAt: string }
  | { state: "invalid" }
  | { state: "rejected"; message: string }
  | { state: "unsigned" };

type AnyRecord = SupplyRecord | DemandRecord | PriceRecord;

interface PublicKey {
  kid: string;
  alg: string;
  public_key: string;
}

interface Envelope {
  v: number;
  kid: string;
  kind: ReceiptKind;
  sha256: string;
  member: string;
  issuedAt: string;
}

const BATCH = 50;

export function receiptKey(kind: ReceiptKind, id: number): string {
  return `${kind}:${id}`;
}

function canonicalJson(value: Record<string, unknown>): string {
  const sorted = Object.keys(value)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = value[key] ?? null;
      return acc;
    }, {});

  return JSON.stringify(sorted);
}

export function canonicalPayload(kind: ReceiptKind, record: AnyRecord): string {
  const base = {
    v: 1,
    kind,
    productId: record.productId,
    productName: record.productName,
    unit: record.unit,
    county: record.county,
    marketName: record.marketName ?? null,
    createdAt: record.createdAt,
  };

  if (kind === "price") {
    const price = record as PriceRecord;

    return canonicalJson({ ...base, price: price.price, currency: price.currency, date: price.observedOn });
  }

  if (kind === "supply") {
    const supply = record as SupplyRecord;

    return canonicalJson({ ...base, quantity: supply.quantity, date: supply.availableFrom });
  }

  const demand = record as DemandRecord;

  return canonicalJson({ ...base, quantity: demand.quantity, date: demand.neededFrom });
}

function b64urlEncode(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text = "";

  view.forEach((byte) => {
    text += String.fromCharCode(byte);
  });

  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(text: string): Uint8Array<ArrayBuffer> {
  const base = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base + "=".repeat((4 - (base.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

export async function sha256(text: string): Promise<string> {
  return b64urlEncode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

// Background notarisation ----------------------------------------------------

let syncing: Promise<number> | null = null;

async function collectPending(): Promise<Array<{ key: string; kind: ReceiptKind; id: number; payload: string; hash: string }>> {
  const [supplies, demands, prices, receipts] = await Promise.all([
    db.supplies.toArray(),
    db.demands.toArray(),
    db.prices.toArray(),
    db.receipts.toArray(),
  ]);
  const existing = new Map(receipts.map((receipt) => [receipt.key, receipt]));
  const pending = [];
  const all: Array<[ReceiptKind, AnyRecord]> = [
    ...supplies.map((record): [ReceiptKind, AnyRecord] => ["supply", record]),
    ...demands.map((record): [ReceiptKind, AnyRecord] => ["demand", record]),
    ...prices.map((record): [ReceiptKind, AnyRecord] => ["price", record]),
  ];

  for (const [kind, record] of all) {
    if (record.id === undefined) {
      continue;
    }

    const key = receiptKey(kind, record.id);
    const stored = existing.get(key);
    const payload = canonicalPayload(kind, record);
    const hash = await sha256(payload);

    // A signed receipt is never replaced: an edit must show up as "changed".
    // A refusal is retried only once the record itself has been corrected.
    if (stored && (stored.ok || stored.payloadHash === hash)) {
      continue;
    }

    pending.push({ key, kind, id: record.id, payload, hash });
  }

  return pending;
}

export function syncReceipts(): Promise<number> {
  syncing ??= (async () => {
    const session = await getSession();

    if (!session) {
      return 0;
    }

    const pending = await collectPending();
    let issued = 0;

    for (let start = 0; start < pending.length; start += BATCH) {
      const batch = pending.slice(start, start + BATCH);
      const response = await postToApi<{
        results: Array<{ ok: boolean; receipt?: string; signature?: string; message?: string; details?: Array<{ field: string; message: string }> }>;
      }>("/receipts", { payloads: batch.map((item) => item.payload) }, session.token);

      const rows: ReceiptRecord[] = batch.map((item, index) => {
        const result = response.results[index];

        if (result?.ok && result.receipt && result.signature) {
          issued += 1;

          return {
            key: item.key,
            kind: item.kind,
            recordId: item.id,
            payloadHash: item.hash,
            ok: true,
            receipt: result.receipt,
            signature: result.signature,
          };
        }

        const reason = result?.details?.map((detail) => `${detail.field}: ${detail.message}`).join("; ");

        return {
          key: item.key,
          kind: item.kind,
          recordId: item.id,
          payloadHash: item.hash,
          ok: false,
          message: reason || result?.message || "The server could not check this record.",
        };
      });

      await db.receipts.bulkPut(rows);
    }

    return issued;
  })().finally(() => {
    syncing = null;
  });

  return syncing;
}

// Verification ---------------------------------------------------------------

let keysPromise: Promise<PublicKey[]> | null = null;
const signatureCache = new Map<string, boolean>();

function publicKeys(): Promise<PublicKey[]> {
  keysPromise ??= fetchFromApi<{ keys: PublicKey[] }>("/receipts/keys")
    .then(async (body) => {
      await db.settings.put({ key: "receiptKeys", value: body.keys });
      return body.keys;
    })
    .catch(async () => {
      keysPromise = null;
      const cached = await db.settings.get("receiptKeys");
      return (cached?.value as PublicKey[] | undefined) ?? [];
    });

  return keysPromise;
}

async function signatureValid(key: PublicKey, receipt: string, signature: string, payload: string): Promise<boolean> {
  const cacheKey = `${key.kid}|${signature}`;
  const cached = signatureCache.get(cacheKey);

  if (cached !== undefined) {
    return cached;
  }

  let valid: boolean;

  try {
    const imported = await crypto.subtle.importKey("raw", b64urlDecode(key.public_key), { name: "Ed25519" }, false, ["verify"]);

    valid = await crypto.subtle.verify({ name: "Ed25519" }, imported, b64urlDecode(signature), new TextEncoder().encode(receipt));
  } catch {
    // Older browsers lack Ed25519 in WebCrypto: ask the server instead.
    const result = await postToApi<{ valid: boolean; reason: string }>("/receipts/verify", { payload, receipt, signature });

    valid = result.valid || result.reason === "record-changed";
  }

  signatureCache.set(cacheKey, valid);

  return valid;
}

export async function statusOf(kind: ReceiptKind, record: AnyRecord, stored: ReceiptRecord | undefined): Promise<ReceiptStatus> {
  if (!stored) {
    return { state: "unsigned" };
  }

  const payload = canonicalPayload(kind, record);
  const hash = await sha256(payload);

  if (!stored.ok) {
    return stored.payloadHash === hash ? { state: "rejected", message: stored.message ?? "" } : { state: "unsigned" };
  }

  let envelope: Envelope;

  try {
    envelope = JSON.parse(stored.receipt ?? "") as Envelope;
  } catch {
    return { state: "invalid" };
  }

  const key = (await publicKeys()).find((candidate) => candidate.kid === envelope.kid);

  if (!key || !(await signatureValid(key, stored.receipt ?? "", stored.signature ?? "", payload))) {
    return { state: "invalid" };
  }

  if (envelope.sha256 !== hash) {
    return { state: "changed", issuedAt: envelope.issuedAt };
  }

  return { state: "verified", issuedAt: envelope.issuedAt, member: envelope.member };
}

export function useReceiptStatuses(kind: ReceiptKind, records: AnyRecord[]): Map<number, ReceiptStatus> {
  const [statuses, setStatuses] = useState<Map<number, ReceiptStatus>>(new Map());
  const { value: receipts } = useLiveDexie(() => db.receipts.where("kind").equals(kind).toArray(), [kind]);

  useEffect(() => {
    if (receipts === undefined) {
      return;
    }

    let cancelled = false;
    const byKey = new Map(receipts.map((receipt) => [receipt.key, receipt]));

    void Promise.all(
      records
        .filter((record) => record.id !== undefined)
        .map(async (record): Promise<[number, ReceiptStatus]> => {
          const id = record.id as number;
          const status = await statusOf(kind, record, byKey.get(receiptKey(kind, id))).catch(
            (): ReceiptStatus => ({ state: "unsigned" }),
          );

          return [id, status];
        }),
    ).then((entries) => {
      if (!cancelled) {
        setStatuses(new Map(entries));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [kind, records, receipts]);

  return statuses;
}

export function summarize(statuses: Map<number, ReceiptStatus>): Record<ReceiptStatus["state"], number> {
  const counts = { verified: 0, changed: 0, invalid: 0, rejected: 0, unsigned: 0 };

  statuses.forEach((status) => {
    counts[status.state] += 1;
  });

  return counts;
}

export const RECEIPT_COPY: Record<ReceiptStatus["state"], { label: string; tone: string; hint: string }> = {
  verified: {
    label: "Verified",
    tone: "is-verified",
    hint: "Checked and signed by Sarateal. Unchanged since.",
  },
  changed: {
    label: "Edited after signing",
    tone: "is-changed",
    hint: "This record no longer matches its signed receipt.",
  },
  invalid: {
    label: "Receipt invalid",
    tone: "is-changed",
    hint: "The receipt's signature doesn't check out.",
  },
  rejected: {
    label: "Not accepted",
    tone: "is-rejected",
    hint: "The server couldn't vouch for this record.",
  },
  unsigned: {
    label: "Unverified",
    tone: "is-unsigned",
    hint: "Sign in to get records checked and signed.",
  },
};
