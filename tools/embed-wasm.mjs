import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wasmPath = resolve(
  root,
  "target/wasm32-unknown-unknown/release/maps_geo_core.wasm",
);
const outputPath = resolve(root, "src/wasm/geo_core.js");
const wasm = readFileSync(wasmPath);
mkdirSync(dirname(outputPath), { recursive: true });
const base64 = wasm.toString("base64");
const source = `const B64 =\n  "${base64}";\nconst bytes =\n  typeof atob === "function"\n    ? Uint8Array.from(atob(B64), (c) => c.charCodeAt(0))\n    : new Uint8Array(Buffer.from(B64, "base64"));\nconst module = new WebAssembly.Module(bytes);\nconst instance = new WebAssembly.Instance(module, {});\nexport const core = instance.exports;\n`;
writeFileSync(outputPath, source, "utf8");
console.log(`embedded ${wasm.length} wasm bytes in ${outputPath}`);
