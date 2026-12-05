import assert from "node:assert/strict";
import { test } from "node:test";

import { formatKm, kmBetween, nearest } from "../src/lib/distance";

const NAIROBI = { latitude: -1.2921, longitude: 36.8219 };
const NAKURU = { latitude: -0.3031, longitude: 36.08 };
const MOMBASA = { latitude: -4.0435, longitude: 39.6682 };

test("distance between two towns is about right", () => {
  const km = kmBetween(NAIROBI, NAKURU);

  assert.ok(km > 130 && km < 150, `Nairobi to Nakuru was ${km}`);
  assert.equal(kmBetween(NAIROBI, NAIROBI), 0);
});

test("distances are said plainly, without false precision", () => {
  assert.equal(formatKm(0.3), "under 1 km");
  assert.equal(formatKm(4.3), "4.5 km");
  assert.equal(formatKm(42.4), "42 km");
  assert.equal(formatKm(437), "440 km");
  assert.equal(formatKm(Number.NaN), "");
});

test("nearest places come first and places without a position are left out", () => {
  const places = [
    { name: "Mombasa", point: MOMBASA },
    { name: "Nowhere", point: null },
    { name: "Nakuru", point: NAKURU },
  ];
  const found = nearest(NAIROBI, places, (place) => place.point, 5);

  assert.deepEqual(
    found.map((entry) => entry.item.name),
    ["Nakuru", "Mombasa"],
  );
  assert.equal(nearest(NAIROBI, places, (place) => place.point, 1).length, 1);
});
