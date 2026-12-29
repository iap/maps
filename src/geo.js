import { core } from "./wasm/geo_core.js";

// Pure geo helpers: no DOM, no Leaflet. Testable in Node.
export const DEFAULT_TILE_URL =
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const DEFAULT_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export function toLatLng(p) {
  if (Array.isArray(p)) return { lat: Number(p[0]), lng: Number(p[1]) };
  if (p && typeof p === "object") {
    if ("lat" in p || "lng" in p)
      return { lat: Number(p.lat), lng: Number(p.lng) };
    if ("latitude" in p || "longitude" in p)
      return { lat: Number(p.latitude), lng: Number(p.longitude) };
    // GeoJSON Point coordinates are [lng, lat]
    if (p.type === "Point" && Array.isArray(p.coordinates))
      return { lat: p.coordinates[1], lng: p.coordinates[0] };
  }
  throw new TypeError(`cannot read lat/lng from ${JSON.stringify(p)}`);
}

export function validate(point) {
  const { lat, lng } = toLatLng(point);
  const error =
    typeof lat === "number" && typeof lng === "number"
      ? core.geo_point_error(lat, lng)
      : 0;
  if (error === 1 || !Number.isFinite(lat) || lat < -90 || lat > 90)
    throw new RangeError(`latitude out of range: ${lat}`);
  if (error === 2 || !Number.isFinite(lng) || lng < -180 || lng > 180)
    throw new RangeError(`longitude out of range: ${lng}`);
  return { lat, lng };
}

export function normalizeMarkers(markers = []) {
  return markers.map((m) => {
    const { lat, lng } = validate(m);
    return {
      lat,
      lng,
      title: m.title ?? m.name ?? "",
      popup: m.popup ?? m.title ?? m.name ?? "",
    };
  });
}

export function boundsOf(points) {
  const pts = points.map(validate);
  const len = pts.length;
  if (!len) return null;
  const latsPtr = core.alloc_f64(len);
  const lngsPtr = core.alloc_f64(len);
  const outPtr = core.alloc_f64(6);
  if (!latsPtr || !lngsPtr || !outPtr) {
    core.dealloc_f64(latsPtr, len);
    core.dealloc_f64(lngsPtr, len);
    core.dealloc_f64(outPtr, 6);
    throw new RangeError("unable to allocate geo bounds buffer");
  }
  let values;
  try {
    const lats = new Float64Array(core.memory.buffer, latsPtr, len);
    const lngs = new Float64Array(core.memory.buffer, lngsPtr, len);
    for (let i = 0; i < len; i++) {
      lats[i] = pts[i].lat;
      lngs[i] = pts[i].lng;
    }
    if (core.geo_bounds(latsPtr, lngsPtr, len, outPtr) !== 1)
      throw new RangeError("invalid bounds input");
    values = Array.from(new Float64Array(core.memory.buffer, outPtr, 6));
  } finally {
    core.dealloc_f64(latsPtr, len);
    core.dealloc_f64(lngsPtr, len);
    core.dealloc_f64(outPtr, 6);
  }
  return {
    minLat: values[0],
    maxLat: values[1],
    minLng: values[2],
    maxLng: values[3],
    center: { lat: values[4], lng: values[5] },
  };
}

export function haversineKm(a, b) {
  const p = validate(a),
    q = validate(b);
  return core.geo_haversine_km(p.lat, p.lng, q.lat, q.lng);
}

/** Slippy-map zoom that fits bounds in a w*h viewport (256px tiles, Web-Mercator approx). */
export function fitZoom(
  bounds,
  { width = 800, height = 600, maxZoom = 18, padding = 24 } = {},
) {
  if (!bounds) return 2;
  return core.geo_fit_zoom(
    bounds.minLat,
    bounds.maxLat,
    bounds.minLng,
    bounds.maxLng,
    width,
    height,
    maxZoom,
    padding,
  );
}
