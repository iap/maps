import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import {
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixturePath = "/test/fixtures/browser-smoke.html";
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    process.platform === "win32" &&
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    process.platform === "win32" &&
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.platform === "win32" &&
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    process.platform === "win32" &&
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    process.platform === "darwin" &&
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    process.platform === "darwin" &&
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    process.platform === "linux" && "/usr/bin/google-chrome",
    process.platform === "linux" && "/usr/bin/google-chrome-stable",
    process.platform === "linux" && "/usr/bin/chromium",
    process.platform === "linux" && "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

function createStaticServer() {
  return createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(
        new URL(request.url, "http://127.0.0.1").pathname,
      );
      const target = resolve(root, `.${pathname}`);
      const relativeTarget = relative(root, target);
      if (
        isAbsolute(relativeTarget) ||
        relativeTarget.startsWith(`..${sep}`) ||
        relativeTarget === ".."
      ) {
        response.writeHead(403);
        response.end("forbidden");
        return;
      }
      const info = await stat(target);
      if (!info.isFile()) {
        response.writeHead(404);
        response.end("not found");
        return;
      }
      const body = await readFile(target);
      response.writeHead(200, {
        "cache-control": "no-store",
        "content-type":
          mimeTypes[extname(target).toLowerCase()] ??
          "application/octet-stream",
      });
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end("not found");
    }
  });
}

function decodeHtmlEntities(text) {
  return text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}

async function runBrowser(browser, url) {
  const userDataDir = await mkdtemp(join(tmpdir(), "maps-browser-"));
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--metrics-recording-only",
    "--mute-audio",
    "--hide-scrollbars",
    "--window-size=800,600",
    `--user-data-dir=${userDataDir}`,
    "--virtual-time-budget=5000",
    "--dump-dom",
    url,
  ];
  try {
    return await new Promise((resolvePromise, reject) => {
      const child = spawn(browser, args, {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr.on("data", (chunk) => {
        stderr += chunk;
      });
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`browser timed out after 30s\n${stderr}`));
      }, 30000);
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on("close", (code, signal) => {
        clearTimeout(timer);
        resolvePromise({ code, signal, stdout, stderr });
      });
    });
  } finally {
    await rm(userDataDir, { recursive: true, force: true });
  }
}

const browser = findBrowser();

test(
  "mounts, updates, and destroys a real Leaflet map in Chrome",
  {
    skip: browser
      ? false
      : "Chrome or Edge executable not found; set CHROME_PATH",
  },
  async (t) => {
    const server = createStaticServer();
    await new Promise((resolvePromise, rejectPromise) => {
      server.once("error", rejectPromise);
      server.listen(0, "127.0.0.1", resolvePromise);
    });
    t.after(
      () => new Promise((resolvePromise) => server.close(resolvePromise)),
    );
    const { port } = server.address();
    const url = `http://127.0.0.1:${port}${fixturePath}`;
    const run = await runBrowser(browser, url);
    const match = run.stdout.match(
      /<pre[^>]*id="result"[^>]*>([\s\S]*?)<\/pre>/,
    );
    const diagnostics = `Chrome exit: ${run.code} (${run.signal})\nstdout:\n${run.stdout}\nstderr:\n${run.stderr}`;
    assert.equal(run.code, 0, diagnostics);
    assert.ok(match, `Fixture result element missing.\n${diagnostics}`);

    let result;
    try {
      result = JSON.parse(decodeHtmlEntities(match[1]));
    } catch (error) {
      assert.fail(
        `Fixture did not return valid JSON: ${match[1]}\n${diagnostics}`,
      );
    }
    assert.equal(result.status, "pass", JSON.stringify(result, null, 2));
    assert.deepEqual(result.checks, [
      "Leaflet initializes on the container",
      "initial map has a valid zoom",
      "initial markers render",
      "addMarker returns an attached marker",
      "added marker renders",
      "fitToMarkers returns true when markers exist",
      "setView updates center and zoom",
      "addGeoJSON attaches a layer to the map",
      "onClick receives {lat, lng}",
      "destroy removes Leaflet panes and controls",
      "container can be reused after destroy",
      "fitToMarkers returns false without markers",
      "createMap reports a missing Leaflet global",
      "createMap rejects a missing container",
    ]);
  },
);
