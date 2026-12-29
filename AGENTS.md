# AGENTS.md

Instructions for AI coding agents working in this repository.

## Project Overview

Reusable, framework-agnostic maps for web apps: pure geo helpers in `src/geo.js` (no DOM/Leaflet, Node-tested) backed by a synchronous embedded Rust/WASM core (`crates/geo-core` → `src/wasm/geo_core.js`), and a thin Leaflet wrapper in `src/maps.js` (`createMap`). No build step for consumers; Leaflet is loaded by the page (CDN or bundler) or injected via `{ L }`. Demo: `index.html`; minimal page: `examples/minimal.html`. Run `npm ci` and `npm test` (`node --test`, covering geo plus a Leaflet browser smoke test that skips when Chrome/Edge is unavailable) before claiming work complete, and run `cargo test --workspace` when changing the Rust core. Keep `src/geo.js` free of external dependencies; do not edit `src/wasm/geo_core.js` by hand — rebuild it with `npm run build:wasm` (requires Rust and the `wasm32-unknown-unknown` target). Popup strings are trusted HTML (Leaflet behaviour) — do not pass untrusted content.

## Guidelines

- Keep changes minimal and aligned with the repo's existing style.
- Do not commit secrets or environment files (`.env`); use `.env.example` instead.
- Run available linters/formatters/tests before declaring work complete; if none exist, say so.
- Avoid self-claiming and embedding unverified detail. Never claim you verified something you did not, and do not over-specify routine conventions in comments (e.g. tagging a commit as "GPG-signed" when the repo requires signing by default). State only what you did and observed.
- Prefer small, focused commits; write subjects as `type(scope): summary` (see `CONTRIBUTING.md`).
- Use branch naming prefixes: `feat/`, `fix/`, `docs/`, `chore/`, `refactor/`, `test/` (see `CONTRIBUTING.md`).
- Open PRs early and keep them small — a series of small, merged PRs is easier to review than one large one.
- Report honestly: state what was tested, what failed, and what was skipped.

## Customization Checklist

When using this template for a new project:

1. Replace this file with project-specific agent instructions (commands, conventions, architecture notes).
2. Update `README.md` and the reporting contact in `SECURITY.md`.
3. Adjust `.github/workflows/ci.yml` for the project's language and test runner.
4. Trim `.gitignore` to the project's stack if desired.
