import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractPageFacts } from "../lib/page.js";
import { collect } from "../lib/collect.js";
import { handleAudit } from "../functions/api/audit.js";
import { checkRateLimit, rateLimitCacheKey } from "../lib/limits.js";

function createMemoryCache() {
  const store = new Map();
  return {
    async match(req) {
      const res = store.get(req.url);
      return res ? res.clone() : undefined;
    },
    async put(req, res) {
      store.set(req.url, res.clone());
    },
  };
}

describe("Correctifs sécurité et robustesse (défauts 1 à 4 et 13)", () => {
  it("1 — borne mémoire et temps sur aria-labelledby massif", () => {
    const filler = `contact ${"é".repeat(290)}`;
    const refs = "a ".repeat(120_000);
    const html = `<span id="a">${filler}</span><a href="/x" aria-labelledby="${refs}"></a>`;

    const start = performance.now();
    const res = extractPageFacts(html, { finalUrl: "https://shop.fr/" });
    const elapsed = performance.now() - start;

    assert.equal(res.html.links.withoutName, 0);
    assert.ok(elapsed < 150, `aria-labelledby massif a pris ${elapsed.toFixed(1)} ms (attendu < 150 ms)`);
  });

  it("2 — reste linéaire sur des dizaines de milliers de <button> et <a> non fermés", () => {
    const buttonsPayload = "<button>".repeat(90_000) + "a<i></i>".repeat(1_000);
    const t0 = performance.now();
    const r1 = extractPageFacts(buttonsPayload, { finalUrl: "https://shop.fr/" });
    const dt1 = performance.now() - t0;
    assert.equal(r1.html.buttons.total, 90_000);
    assert.ok(dt1 < 150, `90 000 <button> non fermés ont pris ${dt1.toFixed(1)} ms (attendu < 150 ms)`);

    const linksPayload = '<a href="/x">'.repeat(40_000) + "a<b></b>".repeat(10_000);
    const t1 = performance.now();
    const r2 = extractPageFacts(linksPayload, { finalUrl: "https://shop.fr/" });
    const dt2 = performance.now() - t1;
    assert.equal(r2.html.links.total, 40_000);
    assert.ok(dt2 < 150, `40 000 <a> non fermés ont pris ${dt2.toFixed(1)} ms (attendu < 150 ms)`);
  });

  it("3a — l'API ignore les paramètres ?… de l'URL demandée mais les conserve sur les redirections", async () => {
    const cache = createMemoryCache();
    const requestedUrls = [];

    const fakeFetch = async (url) => {
      requestedUrls.push(url);
      if (url === "https://boutique.fr/accueil") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://boutique.fr/fr/?lang=fr" },
        });
      }
      if (url === "https://boutique.fr/fr/?lang=fr") {
        return new Response(
          "<!doctype html><html lang='fr'><head><title>Boutique Martin — Mulhouse</title></head><body><h1>Bonjour</h1></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("", { status: 404 });
    };

    const r1 = await handleAudit(
      new Request("https://constat-web.pages.dev/api/audit?url=https%3A%2F%2Fboutique.fr%2Faccueil%3Futm%3D1"),
      { cache, fetch: fakeFetch },
    );
    assert.equal(r1.status, 200);
    const b1 = await r1.json();
    assert.equal(b1.report.url, "https://boutique.fr/fr/?lang=fr");
    assert.ok(requestedUrls.includes("https://boutique.fr/accueil"));
    assert.ok(requestedUrls.includes("https://boutique.fr/fr/?lang=fr"));
    assert.equal(requestedUrls.some((u) => u.includes("utm=1")), false);

    // Deuxième appel avec un autre paramètre ?utm=2 : doit frapper le cache.
    const hitsBefore = requestedUrls.length;
    const r2 = await handleAudit(
      new Request("https://constat-web.pages.dev/api/audit?url=https%3A%2F%2Fboutique.fr%2Faccueil%3Futm%3D2"),
      { cache, fetch: fakeFetch },
    );
    assert.equal(r2.status, 200);
    assert.equal(requestedUrls.length, hitsBefore);
  });

  it("3b — ignore un Sitemap déclaré sur un hôte étranger et accepte sous-domaine/parent", async () => {
    const seen = [];
    const fakeFetch = async (url) => {
      seen.push(url);
      if (url === "https://www.boutique.fr/") {
        return new Response("<!doctype html><html><body><h1>OK</h1></body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (url === "https://www.boutique.fr/robots.txt") {
        return new Response(
          "User-agent: *\nSitemap: https://victime.fr/couteux.xml\n",
          { status: 200, headers: { "content-type": "text/plain" } },
        );
      }
      if (url === "https://www.boutique.fr/sitemap.xml") {
        return new Response("<urlset/>", { status: 200, headers: { "content-type": "application/xml" } });
      }
      return new Response("", { status: 404 });
    };

    const facts = await collect("https://www.boutique.fr/", { fetch: fakeFetch });
    assert.equal(facts.sitemap, true);
    assert.equal(seen.some((u) => u.includes("victime.fr")), false);
    assert.ok(seen.includes("https://www.boutique.fr/sitemap.xml"));

    // Domaine parent autorisé (www.boutique.fr -> boutique.fr).
    const seenParent = [];
    const parentFetch = async (url) => {
      seenParent.push(url);
      if (url === "https://www.boutique.fr/") {
        return new Response("<!doctype html><html><body><h1>OK</h1></body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (url === "https://www.boutique.fr/robots.txt") {
        return new Response(
          "User-agent: *\nSitemap: https://boutique.fr/plan.xml\n",
          { status: 200, headers: { "content-type": "text/plain" } },
        );
      }
      if (url === "https://boutique.fr/plan.xml") {
        return new Response("<urlset/>", { status: 200, headers: { "content-type": "application/xml" } });
      }
      return new Response("", { status: 404 });
    };
    const parentFacts = await collect("https://www.boutique.fr/", { fetch: parentFetch });
    assert.equal(parentFacts.sitemap, true);
    assert.ok(seenParent.includes("https://boutique.fr/plan.xml"));
  });

  it("3c — plafonne à 12 requêtes de pesée par hôte étranger (redirections comprises) et passe aux autres hôtes", async () => {
    const hitsByHost = new Map();
    const bump = (url) => {
      const h = new URL(url).hostname;
      hitsByHost.set(h, (hitsByHost.get(h) || 0) + 1);
    };

    // 18 images sur victime.fr (qui redirigent 1 fois -> 2 req/image), 5 sur autre-cdn.fr, 15 sur cdn.boutique.fr (sous-domaine)
    const imgs = [
      ...Array.from({ length: 18 }, (_, i) => `<img src="https://victime.fr/r${i}.jpg" alt="v">`),
      ...Array.from({ length: 5 }, (_, i) => `<img src="https://autre-cdn.fr/o${i}.jpg" alt="o">`),
      ...Array.from({ length: 15 }, (_, i) => `<img src="https://cdn.boutique.fr/s${i}.jpg" alt="s">`),
    ].join("");

    const fakeFetch = async (url) => {
      bump(url);
      const u = new URL(url);
      if (u.hostname === "boutique.fr" && u.pathname === "/") {
        return new Response(`<!doctype html><html><body>${imgs}</body></html>`, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (u.hostname === "victime.fr" && u.pathname.startsWith("/r")) {
        return new Response(null, { status: 302, headers: { location: `/final${u.pathname}` } });
      }
      if (u.pathname.endsWith(".jpg")) {
        return new Response("x", { status: 206, headers: { "content-range": "bytes 0-0/20000" } });
      }
      return new Response("", { status: 404 });
    };

    const facts = await collect("https://boutique.fr/", { fetch: fakeFetch });
    assert.ok(
      (hitsByHost.get("victime.fr") || 0) <= 12,
      `victime.fr a reçu ${hitsByHost.get("victime.fr")} requêtes (attendu <= 12)`,
    );
    assert.equal(hitsByHost.get("autre-cdn.fr"), 5, "les ressources d'un autre hôte doivent être pesées");
    assert.ok(
      (hitsByHost.get("cdn.boutique.fr") || 0) >= 13,
      `un sous-domaine du site ne doit pas être limité à 12 (reçu ${hitsByHost.get("cdn.boutique.fr")})`,
    );
    assert.ok(facts.resources.items.length <= 25);
  });

  it("4 — normalise les adresses IPv6 sur leur préfixe /64 pour la limite par IP", async () => {
    const k1 = await rateLimitCacheKey("2001:db8:abcd:1234::1", 100);
    const k2 = await rateLimitCacheKey("2001:0DB8:abcd:1234:ffff:eeee:dddd:0002", 100);
    const k3 = await rateLimitCacheKey("2001:db8:abcd:1235::1", 100);
    assert.equal(k1.url, k2.url);
    assert.notEqual(k1.url, k3.url);

    const cache = createMemoryCache();
    let allowed = 0;
    for (let i = 1; i <= 15; i++) {
      const res = await checkRateLimit(`2001:db8:abcd:1234::${i}`, {
        cache,
        now: () => 1_000_000,
      });
      if (res.allowed) allowed += 1;
    }
    assert.equal(allowed, 10);
  });

  it("13 — un repli https -> http n'empoisonne pas la clé de cache https://", async () => {
    const cache = createMemoryCache();
    let httpsWorks = false;

    const fakeFetch = async (url) => {
      if (url.startsWith("https://boulangerie-tls.fr/") && !httpsWorks) {
        throw new TypeError("TLS transient error");
      }
      if (url === "http://boulangerie-tls.fr/" || url === "https://boulangerie-tls.fr/") {
        return new Response(
          "<!doctype html><html lang='fr'><head><title>Boulangerie TLS — Mulhouse</title></head><body><h1>Bonjour</h1></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new Response("", { status: 404 });
    };

    const r1 = await handleAudit(
      new Request("https://constat-web.pages.dev/api/audit?url=boulangerie-tls.fr"),
      { cache, fetch: fakeFetch },
    );
    const b1 = await r1.json();
    assert.equal(b1.report.url, "http://boulangerie-tls.fr/");

    httpsWorks = true;
    const r2 = await handleAudit(
      new Request("https://constat-web.pages.dev/api/audit?url=https%3A%2F%2Fboulangerie-tls.fr%2F"),
      { cache, fetch: fakeFetch },
    );
    const b2 = await r2.json();
    assert.equal(b2.report.url, "https://boulangerie-tls.fr/");
  });
});
