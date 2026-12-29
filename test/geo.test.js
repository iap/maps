import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boundsOf,
  DEFAULT_ATTRIBUTION,
  DEFAULT_TILE_URL,
  fitZoom,
  haversineKm,
  normalizeMarkers,
  toLatLng,
  validate,
} from "../src/geo.js";

function assertClose(actual, expected, tolerance = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

test("exports default tile settings", () => {
  assert.equal(
    DEFAULT_TILE_URL,
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  );
  assert.equal(
    DEFAULT_ATTRIBUTION,
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  );
});

test("toLatLng accepts supported point shapes and coerces numeric strings", () => {
  assert.deepEqual(toLatLng([1, 2]), { lat: 1, lng: 2 });
  assert.deepEqual(toLatLng(["1.5", "-2.5"]), { lat: 1.5, lng: -2.5 });
  assert.deepEqual(toLatLng({ lat: "1", lng: "2" }), { lat: 1, lng: 2 });
  assert.deepEqual(toLatLng({ latitude: "3", longitude: "4" }), {
    lat: 3,
    lng: 4,
  });
  assert.deepEqual(toLatLng({ type: "Point", coordinates: [2, 1] }), {
    lat: 1,
    lng: 2,
  });
});

test("toLatLng rejects unsupported point shapes", () => {
  const invalid = [
    null,
    undefined,
    "x",
    5,
    {},
    { foo: 1 },
    { type: "Point" },
    { type: "Point", coordinates: "bad" },
  ];
  for (const point of invalid) {
    assert.throws(() => toLatLng(point), TypeError);
  }
});

test("validate accepts boundary coordinates and coerces numeric strings", () => {
  assert.deepEqual(validate([-90, -180]), { lat: -90, lng: -180 });
  assert.deepEqual(validate({ lat: 90, lng: 180 }), { lat: 90, lng: 180 });
  assert.deepEqual(validate({ latitude: "45", longitude: "-30" }), {
    lat: 45,
    lng: -30,
  });
  assert.deepEqual(validate({ type: "Point", coordinates: [180, -90] }), {
    lat: -90,
    lng: 180,
  });
});

test("validate rejects invalid coordinates with exact errors", () => {
  const cases = [
    [{ lat: 91, lng: 0 }, "latitude out of range: 91"],
    [{ lat: -91, lng: 0 }, "latitude out of range: -91"],
    [{ lat: NaN, lng: 0 }, "latitude out of range: NaN"],
    [{ lat: Infinity, lng: 0 }, "latitude out of range: Infinity"],
    [{ lat: 0, lng: 181 }, "longitude out of range: 181"],
    [{ lat: 0, lng: -181 }, "longitude out of range: -181"],
    [{ lat: 0, lng: NaN }, "longitude out of range: NaN"],
    [{ lat: 0, lng: -Infinity }, "longitude out of range: -Infinity"],
    [{ lat: NaN, lng: Infinity }, "latitude out of range: NaN"],
    [[0], "longitude out of range: NaN"],
  ];
  for (const [point, message] of cases) {
    assert.throws(() => validate(point), { name: "RangeError", message });
  }
});

test("normalizeMarkers applies nullish defaults and preserves explicit empty strings", () => {
  assert.deepEqual(normalizeMarkers(), []);
  assert.deepEqual(
    normalizeMarkers([
      { lat: 1, lng: 2, name: "A" },
      { lat: 3, lng: 4, title: "B" },
      { lat: 5, lng: 6, title: "C", name: "ignored", popup: "<b>D</b>" },
      { lat: 7, lng: 8, popup: "only popup" },
      { lat: 9, lng: 10, title: "", name: "fallback" },
      { lat: 11, lng: 12, title: null, name: "N" },
    ]),
    [
      { lat: 1, lng: 2, title: "A", popup: "A" },
      { lat: 3, lng: 4, title: "B", popup: "B" },
      { lat: 5, lng: 6, title: "C", popup: "<b>D</b>" },
      { lat: 7, lng: 8, title: "", popup: "only popup" },
      { lat: 9, lng: 10, title: "", popup: "" },
      { lat: 11, lng: 12, title: "N", popup: "N" },
    ],
  );
  assert.throws(() => normalizeMarkers([{ lat: 91, lng: 0 }]), {
    name: "RangeError",
    message: "latitude out of range: 91",
  });
});

test("boundsOf returns null for no points and exact bounds for unsorted points", () => {
  assert.equal(boundsOf([]), null);
  assert.deepEqual(
    boundsOf([
      { lat: 10, lng: -20 },
      { lat: -5, lng: 30 },
      { lat: 10, lng: 0 },
    ]),
    {
      minLat: -5,
      maxLat: 10,
      minLng: -20,
      maxLng: 30,
      center: { lat: 2.5, lng: 5 },
    },
  );
  assert.deepEqual(boundsOf([[-90, -180], [90, 180]]), {
    minLat: -90,
    maxLat: 90,
    minLng: -180,
    maxLng: 180,
    center: { lat: 0, lng: 0 },
  });
});

test("boundsOf keeps a single point exact, does not wrap the antimeridian, and validates points", () => {
  assert.deepEqual(boundsOf([{ lat: 12.5, lng: -45.25 }]), {
    minLat: 12.5,
    maxLat: 12.5,
    minLng: -45.25,
    maxLng: -45.25,
    center: { lat: 12.5, lng: -45.25 },
  });
  assert.deepEqual(
    boundsOf([
      { lat: 0, lng: 170 },
      { lat: 0, lng: -170 },
    ]),
    {
      minLat: 0,
      maxLat: 0,
      minLng: -170,
      maxLng: 170,
      center: { lat: 0, lng: 0 },
    },
  );
  assert.throws(
    () =>
      boundsOf([
        { lat: 0, lng: 0 },
        { lat: 91, lng: 0 },
      ]),
    { name: "RangeError", message: "latitude out of range: 91" },
  );
});

test("haversineKm matches golden distances", () => {
  assert.equal(haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 0 }), 0);
  assertClose(
    haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }),
    111.19492664455873,
  );
  assertClose(
    haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }),
    111.19492664455873,
  );
  assertClose(
    haversineKm(
      { lat: 51.5074, lng: -0.1278 },
      { lat: 40.7128, lng: -74.006 },
    ),
    5570.222179737958,
  );
  assertClose(
    haversineKm({ lat: 0, lng: 179 }, { lat: 0, lng: -179 }),
    222.38985328911653,
  );
  assertClose(
    haversineKm({ lat: 90, lng: 0 }, { lat: -90, lng: 0 }),
    20015.086796020572,
  );
  assert.throws(
    () => haversineKm({ lat: 91, lng: 0 }, { lat: 0, lng: 0 }),
    { name: "RangeError", message: "latitude out of range: 91" },
  );
});

test("fitZoom returns golden zoom levels and clamps spans and viewports", () => {
  const bounds = { minLat: 0, maxLat: 10, minLng: 0, maxLng: 20 };
  assert.equal(fitZoom(null), 2);
  assert.equal(fitZoom(null, { maxZoom: 10 }), 2);
  assert.equal(fitZoom(bounds), 5);
  assert.equal(
    fitZoom(bounds, { width: 800, height: 600, padding: 24 }),
    5,
  );
  assert.equal(
    fitZoom(bounds, { width: 0, height: 0, padding: 0 }),
    0,
  );
  assert.equal(fitZoom({ minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 }), 18);
  assert.equal(
    fitZoom(
      { minLat: 0, maxLat: 1e-12, minLng: 0, maxLng: 1e-12 },
      { maxZoom: 12 },
    ),
    12,
  );
  assert.equal(
    fitZoom({ minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 }),
    1,
  );
});
