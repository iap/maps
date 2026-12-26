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
  if (!Number.isFinite(lat) || lat < -90 || lat > 90)
    throw new RangeError(`latitude out of range: ${lat}`);
  if (!Number.isFinite(lng) || lng < -180 || lng > 180)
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
  if (!pts.length) return null;
  let [minLat, maxLat, minLng, maxLng] = [
    Infinity,
    -Infinity,
    Infinity,
    -Infinity,
  ];
  for (const { lat, lng } of pts) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  }
  return {
    minLat,
    maxLat,
    minLng,
    maxLng,
    center: { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 },
  };
}

export function haversineKm(a, b) {
  const p = validate(a),
    q = validate(b),
    R = 6371;
  const dLat = ((q.lat - p.lat) * Math.PI) / 180,
    dLng = ((q.lng - p.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((p.lat * Math.PI) / 180) *
      Math.cos((q.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Slippy-map zoom that fits bounds in a w*h viewport (256px tiles, Web-Mercator approx). */
export function fitZoom(
  bounds,
  { width = 800, height = 600, maxZoom = 18, padding = 24 } = {},
) {
  if (!bounds) return 2;
  const spanLat = Math.max(bounds.maxLat - bounds.minLat, 1e-9);
  const spanLng = Math.max(bounds.maxLng - bounds.minLng, 1e-9);
  const w = Math.max(width - padding * 2, 1),
    h = Math.max(height - padding * 2, 1);
  const zx = Math.log2((w * 360) / (256 * spanLng));
  const zy = Math.log2((h * 360) / (256 * spanLat));
  return Math.min(maxZoom, Math.max(0, Math.floor(Math.min(zx, zy))));
}
