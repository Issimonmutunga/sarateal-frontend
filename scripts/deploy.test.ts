import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { API_BASE_URL } from "../src/lib/config";
import { ROUTE_META } from "../src/lib/seo";

const ROOT = join(import.meta.dirname, "..");

interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

const vercel = JSON.parse(readFileSync(join(ROOT, "vercel.json"), "utf8")) as {
  cleanUrls?: boolean;
  rewrites?: unknown[];
  headers: HeaderRule[];
};

function header(source: string, key: string): string {
  const value = vercel.headers
    .find((rule) => rule.source === source)
    ?.headers.find((entry) => entry.key.toLowerCase() === key.toLowerCase())?.value;

  assert.ok(value, `vercel.json: ${key} missing for ${source}`);

  return value;
}

function directive(csp: string, name: string): string[] {
  const match = csp.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name} `));

  assert.ok(match, `Content-Security-Policy: ${name} missing`);

  return match.split(/\s+/).slice(1);
}

test("the content security policy lets the app reach everything it calls", () => {
  const csp = header("/(.*)", "Content-Security-Policy");
  const connect = directive(csp, "connect-src");
  const api = new URL(API_BASE_URL);

  assert.ok(connect.includes(api.origin), `connect-src must allow the API at ${api.origin}`);
  assert.ok(
    connect.includes(`${api.protocol === "https:" ? "wss:" : "ws:"}//${api.host}`),
    "connect-src must allow the live community socket on the API host",
  );
  assert.ok(connect.includes("https://nominatim.openstreetmap.org"), "connect-src must allow place lookup");
  assert.ok(directive(csp, "img-src").includes("https://tile.openstreetmap.org"), "img-src must allow map tiles");
});

test("the content security policy stays strict where it matters", () => {
  const csp = header("/(.*)", "Content-Security-Policy");

  assert.deepEqual(directive(csp, "script-src"), ["'self'"], "no inline or third-party scripts");
  assert.deepEqual(directive(csp, "object-src"), ["'none'"]);
  assert.deepEqual(directive(csp, "frame-ancestors"), ["'none'"]);
  assert.deepEqual(directive(csp, "base-uri"), ["'self'"]);
});

test("baseline security headers are set site-wide", () => {
  assert.equal(header("/(.*)", "X-Content-Type-Options"), "nosniff");
  assert.equal(header("/(.*)", "X-Frame-Options"), "DENY");
  assert.match(header("/(.*)", "Strict-Transport-Security"), /max-age=\d{8,}/);
  assert.match(header("/(.*)", "Referrer-Policy"), /strict-origin/);
});

test("hashed assets are cached forever and the service worker never is", () => {
  assert.match(header("/assets/(.*)", "Cache-Control"), /immutable/);
  assert.equal(header("/sw.js", "Cache-Control"), "no-cache");
});

test("unknown addresses get a real 404 instead of the home page", () => {
  assert.equal(vercel.cleanUrls, true, "clean URLs map /about to about.html");
  assert.equal(vercel.rewrites, undefined, "a catch-all rewrite would turn every typo into a 200");
});

test("the service worker template keeps its placeholders and its scope limits", () => {
  const template = readFileSync(join(ROOT, "scripts", "sw.template.js"), "utf8");

  assert.ok(template.includes('"__VERSION__"') && template.includes("__PRECACHE__"));
  assert.ok(template.includes("url.origin !== self.location.origin"), "cross-origin requests are left alone");
  assert.ok(template.includes('request.method !== "GET"'), "only GET requests are handled");
});

test("the install manifest is valid and opens the workspace", () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, "public", "manifest.webmanifest"), "utf8")) as {
    start_url: string;
    icons: Array<{ src: string; sizes: string; purpose: string }>;
  };

  assert.ok(manifest.start_url in ROUTE_META, "start_url is a real page");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"));

  for (const icon of manifest.icons) {
    assert.ok(readFileSync(join(ROOT, "public", icon.src)).length > 0, `${icon.src} exists`);
  }
});
