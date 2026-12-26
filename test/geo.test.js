import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boundsOf,
  fitZoom,
  haversineKm,
  normalizeMarkers,
  toLatLng,
  validate,
} from "../src/geo.js";

test("toLatLng accepts array, lat/lng, latitude/longitude, GeoJSON Point", () => {
  assert.deepEqual(toLatLng([1, 2]), { lat: 1, lng: 2 });
  assert.deepEqual(toLatLng({ lat: 1, lng: 2 }), { lat: 1, lng: 2 });
  assert.deepEqual(toLatLng({ latitude: 1, longitude: 2 }), { lat: 1, lng: 2 });
  assert.deepEqual(toLatLng({ type: "Point", coordinates: [2, 1] }), {
    lat: 1,
    lng: 2,
  });
});

test("validate rejects out-of-range", () => {
  assert.throws(() => validate({ lat: 91, lng: 0 }), RangeError);
  assert.throws(() => validate({ lat: 0, lng: 181 }), RangeError);
});

test("boundsOf and fitZoom", () => {
  const b = boundsOf([
    { lat: 0, lng: 0 },
    { lat: 10, lng: 20 },
  ]);
  assert.deepEqual(b.center, { lat: 5, lng: 10 });
  assert.equal(boundsOf([]), null);
  const z = fitZoom(b, { width: 800, height: 600 });
  assert.ok(z >= 3 && z <= 6, `zoom ${z}`);
});

test("haversineKm known distance (1 degree lat ~111.19 km)", () => {
  assert.ok(
    Math.abs(haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 }) - 111.195) <
      0.01,
  );
});

test("normalizeMarkers defaults title/popup", () => {
  assert.deepEqual(normalizeMarkers([{ lat: 1, lng: 2, name: "A" }]), [
    { lat: 1, lng: 2, title: "A", popup: "A" },
  ]);
});
