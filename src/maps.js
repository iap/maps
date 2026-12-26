// Framework-agnostic reusable map wrapper around Leaflet.
// Usage: load Leaflet (CDN or bundler), then createMap(element, options).
// The Leaflet global can be injected for tests or non-global bundling.
import {
  DEFAULT_ATTRIBUTION,
  DEFAULT_TILE_URL,
  boundsOf,
  fitZoom,
  normalizeMarkers,
  validate,
} from "./geo.js";

export function createMap(el, opts = {}) {
  const L = opts.L ?? globalThis.L;
  if (!L)
    throw new Error(
      "Leaflet not found: load it before createMap(), or pass { L }",
    );
  if (!el) throw new TypeError("createMap requires a DOM element");

  const markers = normalizeMarkers(opts.markers ?? []);
  const b = opts.bounds ?? boundsOf(markers);
  const center = opts.center
    ? validate(opts.center)
    : (b?.center ?? { lat: 20, lng: 0 });
  const zoom =
    opts.zoom ??
    ((opts.fit ?? markers.length > 1) ? fitZoom(b, opts.viewport) : 13);

  const map = L.map(el, opts.mapOptions ?? {}).setView(
    [center.lat, center.lng],
    zoom,
  );
  L.tileLayer(opts.tileUrl ?? DEFAULT_TILE_URL, {
    attribution: opts.attribution ?? DEFAULT_ATTRIBUTION,
    maxZoom: 19,
  }).addTo(map);

  const layer = L.layerGroup().addTo(map);
  const addMarker = (m) => {
    const p = normalizeMarkers([m])[0];
    const marker = L.marker([p.lat, p.lng]);
    if (p.popup) marker.bindPopup(p.popup); // caller-supplied; treat as trusted HTML
    marker.addTo(layer);
    return marker;
  };
  markers.forEach(addMarker);

  let geojsonLayer = null;
  if (opts.geojson) {
    geojsonLayer = L.geoJSON(opts.geojson, opts.geojsonOptions ?? {}).addTo(
      map,
    );
  }
  if (opts.onClick)
    map.on("click", (e) =>
      opts.onClick({ lat: e.latlng.lat, lng: e.latlng.lng }),
    );

  return {
    map,
    addMarker,
    addGeoJSON(data, options) {
      geojsonLayer = L.geoJSON(data, options ?? {}).addTo(map);
      return geojsonLayer;
    },
    fitToMarkers(padding = 24) {
      const bb = boundsOf(markers);
      if (!bb) return false;
      map.fitBounds(
        [
          [bb.minLat, bb.minLng],
          [bb.maxLat, bb.maxLng],
        ],
        { padding: [padding, padding] },
      );
      return true;
    },
    setView(point, z) {
      const p = validate(point);
      map.setView([p.lat, p.lng], z ?? map.getZoom());
    },
    destroy() {
      map.remove();
    },
  };
}
export { DEFAULT_ATTRIBUTION, DEFAULT_TILE_URL };
