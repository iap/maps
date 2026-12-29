# maps

Reusable, framework-agnostic maps for web apps. The numeric geo helpers are
backed by a small synchronous Rust/WASM core (`crates/geo-core`, embedded in
`src/wasm/geo_core.js`); `src/geo.js` keeps point coercion and marker defaults
in JavaScript, and `src/maps.js` is a thin Leaflet wrapper. Works in vanilla
JS, React, Vue, Svelte — mount on a `<div>`, call `destroy()` on unmount. No
build step is required to consume the package.

```sh
npm ci                 # install the Leaflet devDependency for browser tests
npm test               # Node tests and the real Leaflet browser smoke test
npm run test:browser   # browser smoke test only (Chrome or Edge)
cargo test --workspace # Rust core unit tests
npm run build:wasm     # rebuild the embedded geo core (requires Rust)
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
`normalizeMarkers`, `validate` — reuse them without a map at all. The numeric
helpers (`boundsOf`, `fitZoom`, `haversineKm`, and numeric validation) run on
the embedded Rust/WASM core; point coercion and marker defaults stay in JS.

## Demo

Serve the repo root (`npx serve .` or any static server) and open
`index.html`. `examples/minimal.html` is the smallest working page.

## Development

`src/wasm/geo_core.js` is generated from `crates/geo-core` and committed so
using the package or running geo tests needs only Node.js. The browser smoke
test uses the Leaflet devDependency and an installed Chrome or Edge (set
`CHROME_PATH` to choose one; it skips when no browser is available). To change
the core, install Rust with the `wasm32-unknown-unknown` target, run
`cargo test --workspace`, and run `npm run build:wasm`; commit the regenerated
file with the Rust change.

Notes: marker `popup` strings are inserted as HTML (Leaflet behaviour) —
pass trusted content only. Tiles default to OpenStreetMap; set `tileUrl`
for your provider and honour its attribution terms.
