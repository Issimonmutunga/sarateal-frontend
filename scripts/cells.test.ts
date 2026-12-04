import assert from "node:assert/strict";
import { test } from "node:test";

import { CELL_COUNTY_ZOOM, CELL_FINE_ZOOM, cellBounds, cellFor, cellWidthKm, dotsFor, groupForZoom, isCell, stickyCell } from "../src/lib/cells";

const NAIROBI: [number, number] = [-1.2921, 36.8219];

test("a point falls inside the square it is snapped to", () => {
  const cell = cellFor(...NAIROBI);
  const bounds = cellBounds(cell);

  assert.equal(cell.length, CELL_FINE_ZOOM);
  assert.ok(isCell(cell));
  assert.ok(NAIROBI[0] <= bounds.north && NAIROBI[0] >= bounds.south);
  assert.ok(NAIROBI[1] >= bounds.west && NAIROBI[1] <= bounds.east);
});

test("a coarser square is a prefix of the finer one", () => {
  const fine = cellFor(...NAIROBI);
  const county = cellFor(...NAIROBI, CELL_COUNTY_ZOOM);

  assert.ok(fine.startsWith(county));
});

test("the finest square is a few kilometres across, never a street", () => {
  const width = cellWidthKm(cellFor(...NAIROBI));

  assert.ok(width > 4 && width < 6, `width was ${width}`);
});

test("nearby points share a square, so the square says nothing finer", () => {
  const cell = cellFor(...NAIROBI);
  const bounds = cellBounds(cell);
  const corner = cellFor(bounds.south + 0.0001, bounds.west + 0.0001);
  const opposite = cellFor(bounds.north - 0.0001, bounds.east - 0.0001);

  assert.equal(corner, cell);
  assert.equal(opposite, cell);
});

test("a wobble across an edge does not change the square", () => {
  const cell = cellFor(...NAIROBI);
  const bounds = cellBounds(cell);
  const width = bounds.east - bounds.west;
  const justOutside = bounds.east + width * 0.1;
  const wellOutside = bounds.east + width * 0.6;

  assert.equal(stickyCell(cell, NAIROBI[0], justOutside), cell);
  assert.notEqual(stickyCell(cell, NAIROBI[0], wellOutside), cell);
  assert.equal(stickyCell(null, ...NAIROBI), cell);
});

test("changing precision ignores the old square", () => {
  const fine = cellFor(...NAIROBI);

  assert.equal(stickyCell(fine, ...NAIROBI, CELL_COUNTY_ZOOM), cellFor(...NAIROBI, CELL_COUNTY_ZOOM));
});

test("dots depend only on the square and the count", () => {
  const cell = cellFor(...NAIROBI);
  const bounds = cellBounds(cell);
  const dots = dotsFor(cell, 7);

  assert.equal(dots.length, 7);
  assert.deepEqual(dotsFor(cell, 7), dots);
  assert.deepEqual(dotsFor(cell, 3), dots.slice(0, 3));

  for (const [latitude, longitude] of dots) {
    assert.ok(latitude < bounds.north && latitude > bounds.south);
    assert.ok(longitude > bounds.west && longitude < bounds.east);
  }

  assert.equal(new Set(dots.map((dot) => dot.join(","))).size, 7);
  assert.equal(dotsFor(cell, 500).length, 40);
});

test("only square names are accepted", () => {
  assert.ok(!isCell("-1.2921,36.8219"));
  assert.ok(!isCell("0123"));
  assert.ok(!isCell("4".repeat(13)));
  assert.ok(!isCell(null));
});

test("zoomed out, small squares fold into one readable square", () => {
  const cell = cellFor(...NAIROBI);
  const sibling = cell.slice(0, -1) + (cell.endsWith("0") ? "1" : "0");
  const grouped = groupForZoom(
    [
      { cell, count: 6 },
      { cell: sibling, count: 5 },
    ],
    6,
  );

  assert.deepEqual(grouped, [{ cell: cell.slice(0, 8), count: 11 }]);
  assert.equal(groupForZoom([{ cell, count: 6 }], 11)[0].cell, cell);
  assert.deepEqual(groupForZoom([{ cell: cell.slice(0, 8), count: 0 }], 6), [{ cell: cell.slice(0, 8), count: 0 }]);
});
