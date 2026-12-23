import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createTestWorker, networkErrorResponse } from "./helpers/worker.js";
import { rateLimitCacheKey } from "../lib/limits.js";

describe("API /api/audit et limits.js (dans Miniflare)", () => {
  let env;

  before(async () => {
    env = await createTestWorker("api");
  });

  after(async () => {
    if (env) await env.dispose();
  });

  function callApi(urlParam, headers = {}) {
    const query = urlParam === undefined ? "" : `?url=${encodeURIComponent(urlParam)}`;
    return env.dispatch(`/api/audit${query}`, { headers });
  }

  it("ne stocke jamais l'adresse IP en clair dans la clé de cache de limite", async () => {
    const ip = "203.0.113.42";
    const req = await rateLimitCacheKey(ip, 12345);
    assert.equal(req.url.includes(ip), false);
    assert.match(req.url, /\/v1\/rate\/[0-9a-f]{64}\/12345$/);
  });

  it("renvoie 200 avec les en-têtes requis et met en cache le rapport 10 minutes", async () => {
    let pageHits = 0;
    env.setOutbound((req) => {
      if (req.url === "https://commerce-cache.fr/") {
        pageHits += 1;
        return new env.Response(
          "<!doctype html><html lang='fr'><head><title>Commerce</title></head><body><h1>Bonjour</h1></body></html>",
          { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
        );
      }
      return new env.Response("", { status: 404 });
    });

    const r1 = await callApi("https://commerce-cache.fr/", {
      "cf-connecting-ip": "198.51.100.1",
      "sec-fetch-site": "same-origin",
    });
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get("cache-control"), "no-store");
    assert.equal(r1.headers.get("x-content-type-options"), "nosniff");
    const body1 = await r1.json();
    assert.equal(body1.ok, true);
    assert.equal(body1.report.url, "https://commerce-cache.fr/");
    assert.equal(pageHits, 1);

    // Second appel : doit servir depuis le cache sans re-télécharger le site.
    const r2 = await callApi("https://commerce-cache.fr/", {
      "cf-connecting-ip": "198.51.100.2",
      "sec-fetch-site": "none",
    });
    assert.equal(r2.status, 200);
    const body2 = await r2.json();
    assert.equal(body2.ok, true);
    assert.equal(body2.report.url, "https://commerce-cache.fr/");
    assert.equal(pageHits, 1);
  });

  it("renvoie chaque code d'erreur et statut HTTP du contrat", async () => {
    env.setOutbound(async (req) => {
      if (req.url === "https://api-unreachable.fr/") return networkErrorResponse();
      if (req.url === "https://api-timeout.fr/") {
        await new Promise((r) => setTimeout(r, 250));
        return new env.Response("<html><body>tard</body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (req.url === "https://api-refused.fr/") {
        return new env.Response("Blocked", { status: 403 });
      }
      if (req.url === "https://api-http-err.fr/") {
        return new env.Response("Error", { status: 500 });
      }
      if (req.url === "https://api-not-html.fr/") {
        return new env.Response('{"ok":true}', {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (req.url === "https://api-loop.fr/") {
        return new env.Response(null, {
          status: 302,
          headers: { location: "https://api-loop.fr/" },
        });
      }
      return new env.Response("", { status: 404 });
    });

    const cases = [
      { url: undefined, headers: {}, status: 400, code: "INVALID_URL" },
      { url: "ftp://site.fr", headers: {}, status: 400, code: "INVALID_URL" },
      { url: "http://127.0.0.1/", headers: {}, status: 400, code: "BLOCKED_HOST" },
      {
        url: "https://commerce.fr",
        headers: { "sec-fetch-site": "cross-site" },
        status: 403,
        code: "FORBIDDEN",
      },
      {
        url: "https://commerce.fr",
        headers: { "sec-fetch-site": "same-site" },
        status: 403,
        code: "FORBIDDEN",
      },
      {
        url: "https://api-unreachable.fr/",
        headers: { "cf-connecting-ip": "198.51.100.11" },
        status: 502,
        code: "UNREACHABLE",
      },
      {
        url: "https://api-timeout.fr/",
        headers: {
          "cf-connecting-ip": "198.51.100.12",
          "x-test-page-timeout-ms": "60",
        },
        status: 504,
        code: "TIMEOUT",
      },
      {
        url: "https://api-refused.fr/",
        headers: { "cf-connecting-ip": "198.51.100.13" },
        status: 502,
        code: "REFUSED",
      },
      {
        url: "https://api-http-err.fr/",
        headers: { "cf-connecting-ip": "198.51.100.14" },
        status: 502,
        code: "HTTP_ERROR",
      },
      {
        url: "https://api-not-html.fr/",
        headers: { "cf-connecting-ip": "198.51.100.15" },
        status: 422,
        code: "NOT_HTML",
      },
      {
        url: "https://api-loop.fr/",
        headers: { "cf-connecting-ip": "198.51.100.16" },
        status: 502,
        code: "TOO_MANY_REDIRECTS",
      },
    ];

    for (const c of cases) {
      const res = await callApi(c.url, c.headers);
      assert.equal(res.status, c.status, `statut pour ${c.code}`);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      const data = await res.json();
      assert.equal(data.ok, false);
      assert.equal(data.error.code, c.code);
      assert.equal(typeof data.error.message, "string");
      assert.ok(data.error.message.length > 10);
    }
  });

  it("applique la limite de 10 analyses par IP puis renvoie 429 RATE_LIMITED avec Retry-After", async () => {
    env.setOutbound((req) => {
      if (req.url.endsWith("/")) {
        return new env.Response("<html><head><title>Site</title></head><body><p>OK</p></body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return new env.Response("", { status: 404 });
    });

    const ip = "203.0.113.99";
    for (let i = 1; i <= 10; i++) {
      const res = await callApi(`https://limite-${i}.fr/`, { "cf-connecting-ip": ip });
      assert.equal(res.status, 200, `analyse #${i} devrait réussir`);
    }

    const eleventh = await callApi("https://limite-11.fr/", { "cf-connecting-ip": ip });
    assert.equal(eleventh.status, 429);
    const retryAfter = Number(eleventh.headers.get("retry-after"));
    assert.ok(Number.isInteger(retryAfter) && retryAfter > 0 && retryAfter <= 600);
    const data = await eleventh.json();
    assert.equal(data.ok, false);
    assert.equal(data.error.code, "RATE_LIMITED");

    // Une autre IP n'est pas bloquée.
    const otherIp = await callApi("https://limite-11.fr/", {
      "cf-connecting-ip": "203.0.113.100",
    });
    assert.equal(otherIp.status, 200);
  });

  it("continue de fonctionner si la Cache API est en panne et ne divulgue jamais d'erreur interne", async () => {
    env.setOutbound((req) => {
      if (req.url === "https://panne-cache.fr/") {
        return new env.Response("<html><head><title>OK</title></head><body><p>OK</p></body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return new env.Response("", { status: 404 });
    });

    const okRes = await callApi("https://panne-cache.fr/", {
      "cf-connecting-ip": "198.51.100.50",
      "x-test-broken-cache": "1",
    });
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.ok, true);

    const errRes = await callApi("https://panne-cache.fr/", {
      "cf-connecting-ip": "198.51.100.51",
      "x-test-broken-cache": "1",
      "x-test-throw-report": "1",
    });
    assert.equal(errRes.status, 500);
    const text = await errRes.text();
    assert.equal(text.includes("SECRET_INTERNAL_STACK_TOKEN"), false);
    const errData = JSON.parse(text);
    assert.equal(errData.ok, false);
    assert.equal(errData.error.code, "INTERNAL_ERROR");
  });
});
