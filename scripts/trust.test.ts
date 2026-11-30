import assert from "node:assert/strict";
import { test } from "node:test";

import { safetyCode } from "../src/lib/community";
import type { PriceRecord, SupplyRecord } from "../src/lib/db";
import { normalizeReceipts } from "../src/lib/export";
import { canonicalPayload, sha256 } from "../src/lib/receipts";

const price: PriceRecord = {
  id: 7,
  contributor: "You",
  productId: 1,
  productName: "Maize",
  unit: "kg",
  price: 52.5,
  currency: "KES",
  county: "Nakuru",
  marketName: "Nakuru Market",
  observedOn: "2026-11-30",
  notes: "local-only notes are not signed",
  createdAt: "2026-11-30T08:00:00.000Z",
};

test("canonical payload has sorted keys and only the attested fields", () => {
  const payload = canonicalPayload("price", price);

  assert.equal(
    payload,
    '{"county":"Nakuru","createdAt":"2026-11-30T08:00:00.000Z","currency":"KES","date":"2026-11-30","kind":"price","marketName":"Nakuru Market","price":52.5,"productId":1,"productName":"Maize","unit":"kg","v":1}',
  );
  assert.ok(!payload.includes("notes"));
  assert.ok(!payload.includes("contributor"));
});

test("canonical payload ignores property order and normalises missing market", () => {
  const reordered = Object.fromEntries(Object.entries(price).reverse()) as unknown as PriceRecord;
  const supply: SupplyRecord = {
    contributor: "You",
    productId: 1,
    productName: "Maize",
    quantity: 2000,
    unit: "kg",
    county: "Bungoma",
    availableFrom: "2026-11-01",
    createdAt: "2026-11-01T08:00:00.000Z",
  };

  assert.equal(canonicalPayload("price", reordered), canonicalPayload("price", price));
  assert.match(canonicalPayload("supply", supply), /"marketName":null/);
  assert.match(canonicalPayload("supply", supply), /"date":"2026-11-01"/);
});

test("any edit changes the record fingerprint", async () => {
  const original = await sha256(canonicalPayload("price", price));
  const edited = await sha256(canonicalPayload("price", { ...price, price: 30 }));
  const notesOnly = await sha256(canonicalPayload("price", { ...price, notes: "changed" }));

  assert.notEqual(original, edited);
  assert.equal(original, notesOnly);
});

test("imported receipts keep only well-formed signed entries", () => {
  const receipts = normalizeReceipts([
    { kind: "price", recordId: 7, ok: true, receipt: "{}", signature: "sig", payloadHash: "h", key: "spoofed" },
    { kind: "price", recordId: 8, ok: false, message: "refused" },
    { kind: "loan", recordId: 9, ok: true, receipt: "{}", signature: "s", payloadHash: "h" },
    { kind: "supply", recordId: "10", ok: true, receipt: "{}", signature: "s", payloadHash: "h" },
    null,
  ]);

  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].key, "price:7");
  assert.deepEqual(normalizeReceipts(undefined), []);
});

test("safety codes match on both sides and differ between pairs", async () => {
  const alice = { kty: "EC", crv: "P-256", x: "aliceX", y: "aliceY" };
  const bob = { kty: "EC", crv: "P-256", x: "bobX", y: "bobY" };
  const eve = { kty: "EC", crv: "P-256", x: "eveX", y: "eveY" };

  const ab = await safetyCode(alice, bob);

  assert.equal(ab, await safetyCode(bob, alice));
  assert.notEqual(ab, await safetyCode(alice, eve));
  assert.match(ab, /^\d{4} \d{4} \d{4} \d{4} \d{4}$/);
});
