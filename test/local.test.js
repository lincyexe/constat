// Local mode: allowed on the command line, impossible from the public website.

import assert from "node:assert/strict";
import { test } from "node:test";
import { handleAudit } from "../functions/api/audit.js";
import { audit } from "../lib/audit.js";
import { checkUrl } from "../lib/guard.js";
import { RULE_IDS, audit as publicAudit } from "../index.js";

const LOCAL = ["localhost:3000", "http://127.0.0.1:8080/", "192.168.1.20", "http://[::1]:5173/", "http://nas.local/", "http://169.254.169.254/"];
const HTML = "<!doctype html><title>Page</title><h1>Hello</h1>";

test("Without permission a local address is refused; with it, it goes through over http", () => {
  for (const address of LOCAL) {
    assert.equal(checkUrl(address).ok, false, address);
    const allowed = checkUrl(address, { allowLocal: true });
    assert.equal(allowed.ok, true, address);
    assert.ok(allowed.url.startsWith("http://"), address);
  }
  assert.equal(checkUrl("example.com", { allowLocal: true }).url, "https://example.com/");
  assert.equal(checkUrl("ftp://localhost/", { allowLocal: true }).ok, false);
});

test("The public website refuses local addresses, even if the request asks for local mode", async () => {
  let fetched = 0;
  const fetch = async () => { fetched += 1; return new Response(HTML); };
  for (const address of LOCAL) {
    const url = `https://constat.example/api/audit?url=${encodeURIComponent(address)}&allowLocal=true&allow-local=true`;
    const response = await handleAudit(new Request(url), { fetch, cache: null });
    assert.equal(response.status, 400, address);
  }
  assert.equal(fetched, 0);
});

test("A public site never benefits from local mode: redirects and files", async () => {
  const seen = [];
  const page = `${HTML}<img src="http://127.0.0.1:9000/private.png"><script src="http://localhost/x.js"></script>`;
  await audit("https://public-shop.com/", {
    allowLocal: true,
    fetch: async (url) => {
      seen.push(new URL(url).hostname);
      return new Response(page, { headers: { "content-type": "text/html" } });
    },
  });
  assert.ok(seen.length > 0);
  assert.deepEqual([...new Set(seen)], ["public-shop.com"]);

  const redirect = async () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1/" } });
  await assert.rejects(audit("https://public-shop.com/", { allowLocal: true, fetch: redirect }), { code: "BLOCKED_HOST" });
});

test("The package can be imported as a library", () => {
  assert.equal(publicAudit, audit);
  assert.equal(RULE_IDS.length, 28);
});
