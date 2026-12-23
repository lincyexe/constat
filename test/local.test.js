// Mode local : permis dans la ligne de commande, impossible depuis le site public.

import assert from "node:assert/strict";
import { test } from "node:test";
import { handleAudit } from "../functions/api/audit.js";
import { audit } from "../lib/audit.js";
import { checkUrl } from "../lib/guard.js";
import { RULE_IDS, audit as publicAudit } from "../index.js";

const LOCAL = ["localhost:3000", "http://127.0.0.1:8080/", "192.168.1.20", "http://[::1]:5173/", "http://nas.local/", "http://169.254.169.254/"];
const HTML = "<!doctype html><title>Page</title><h1>Hello</h1>";

test("Sans permission, une adresse locale est refusée ; avec, elle passe en http", () => {
  for (const address of LOCAL) {
    assert.equal(checkUrl(address).ok, false, address);
    const allowed = checkUrl(address, { allowLocal: true });
    assert.equal(allowed.ok, true, address);
    assert.ok(allowed.url.startsWith("http://"), address);
  }
  assert.equal(checkUrl("example.com", { allowLocal: true }).url, "https://example.com/");
  assert.equal(checkUrl("ftp://localhost/", { allowLocal: true }).ok, false);
});

test("Le site public refuse les adresses locales, même si la requête réclame le mode local", async () => {
  let fetched = 0;
  const fetch = async () => { fetched += 1; return new Response(HTML); };
  for (const address of LOCAL) {
    const url = `https://constat.example/api/audit?url=${encodeURIComponent(address)}&allowLocal=true&allow-local=true`;
    const response = await handleAudit(new Request(url), { fetch, cache: null });
    assert.equal(response.status, 400, address);
  }
  assert.equal(fetched, 0);
});

test("Un site public ne profite jamais du mode local : redirections et fichiers", async () => {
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

test("Le paquet s'importe comme une bibliothèque", () => {
  assert.equal(publicAudit, audit);
  assert.equal(RULE_IDS.length, 28);
});
