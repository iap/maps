# maps

Reusable, framework-agnostic maps for web apps. Zero build step: pure geo
helpers (`src/geo.js`, testable in Node) plus a thin Leaflet wrapper
(`src/maps.js`). Works in vanilla JS, React, Vue, Svelte — mount on a
`<div>`, call `destroy()` on unmount.

```sh
npm test          # node --test, no dependencies
```

## Use

Load Leaflet (CDN below, or your bundler), then:

```html
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<div id="map" style="height:60vh"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script type="module">
import { createMap } from "./src/maps.js";

const app = createMap(document.getElementById("map"), {
  markers: [{ lat: 51.5074, lng: -0.1278, title: "London" }],
  onClick: ({ lat, lng }) => app.addMarker({ lat, lng }),
});
app.fitToMarkers();
// later (e.g. React useEffect cleanup): app.destroy();
</script>
```

Points accept `[lat, lng]`, `{lat, lng}`, `{latitude, longitude}`, or a
GeoJSON Point. Options: `center`, `zoom`, `fit`, `tileUrl`, `attribution`,
`geojson`, `geojsonOptions`, `onClick`, `L` (inject Leaflet instead of the
global).

Pure helpers in `src/geo.js`: `boundsOf`, `fitZoom`, `haversineKm`,
`normalizeMarkers`, `validate` — reuse them without a map at all.

## Demo

Serve the repo root (`npx serve .` or any static server) and open
`index.html`. `examples/minimal.html` is the smallest working page.

Notes: marker `popup` strings are inserted as HTML (Leaflet behaviour) —
pass trusted content only. Tiles default to OpenStreetMap; set `tileUrl`
for your provider and honour its attribution terms.
