import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createTestWorker, isWeighing, networkErrorResponse, sizeResponse } from "./helpers/worker.js";
import { USER_AGENT } from "../lib/collect.js";

describe("collect.js (dans Miniflare avec faux Internet)", () => {
  let env;

  before(async () => {
    env = await createTestWorker("collect");
  });

  after(async () => {
    if (env) await env.dispose();
  });

  async function runCollect(url, extraQuery = "") {
    const res = await env.dispatch(`/?url=${encodeURIComponent(url)}${extraQuery}`);
    return res.json();
  }

  it("collecte une page complète (en-têtes, HTML, accessibilité, base, srcset, ressources, robots, sitemap)", async () => {
    const seenAgents = new Set();
    const html = `<!doctype html>
      <html lang="fr">
      <head>
        <base href="https://boulangerie-dupont.fr/site/">
        <title>Boulangerie &amp; P&acirc;tisserie Dupont</title>
        <meta name="description" content="Pains au levain et viennoiseries &agrave; Mulhouse.">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="robots" content="index, follow">
        <meta name="generator" content="WordPress 6.7">
        <meta property="og:title" content="Boulangerie Dupont">
        <meta property="og:description" content="Artisan boulanger">
        <meta property="og:image" content="images/partage.jpg">
        <link rel="canonical" href="accueil">
        <link rel="icon" href="/favicon.ico">
        <link rel="stylesheet" href="css/style.css">
      </head>
      <body>
        <script>const invisibleScriptText = "ne doit pas compter dans textLength";</script>
        <style>.cache { display: none; }</style>
        <h1>Boulangerie Dupont</h1>
        <h2>Nos pains</h2>
        <h3>Le levain</h3>
        <p>Appelez-nous au 03 89 45 67 89 ou passez en boutique.</p>

        <img src="images/pain.jpg" alt="Pain au levain" width="800" height="600">
        <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="" width="1" height="1">
        <img srcset="images/w_400,q_80/tarte.jpg 400w, images/w_800,q_80/tarte.jpg 800w" width="400" height="300">
        <img src="http://cdn.boulangerie-dupont.fr/ancien.jpg" alt="Ancienne photo">

        <a href="/mentions-l%C3%A9gales">Mentions l&eacute;gales</a>
        <a href="/politique-confidentialite">Confidentialit&eacute;</a>
        <a href="/nous-trouver">Nous trouver</a>
        <a href="mailto:bonjour@boulangerie-dupont.fr">bonjour@boulangerie-dupont.fr</a>
        <a href="/promo" aria-labelledby="promo-label"></a>
        <span id="promo-label">Voir les promos</span>
        <a href="/logo"><img src="images/logo.png" alt="Retour accueil" width="120" height="40"></a>
        <a href="/vide"></a>

        <button aria-label="Ouvrir le menu"></button>
        <button title="Fermer"></button>
        <button></button>

        <form>
          <input type="hidden" name="csrf" value="123">
          <input type="submit" value="Envoyer">
          <input type="button" value="Aide">
          <label><input type="text" name="nom"> Votre nom</label>
          <input id="champ-email" type="email" name="email">
          <label for="champ-email">Votre e-mail</label>
          <textarea name="message"></textarea>
        </form>

        <script src="https://www.googletagmanager.com/gtag/js?id=G-ABC123"></script>
        <script src="https://static.axept.io/sdk.js"></script>
      </body>
      </html>`;

    env.setOutbound((req) => {
      seenAgents.add(req.headers.get("user-agent"));
      const u = req.url;

      if (u === "https://boulangerie-dupont.fr/") {
        return new env.Response(html, {
          status: 200,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "strict-transport-security": "max-age=31536000; includeSubDomains",
            "x-content-type-options": "nosniff",
            "x-frame-options": "SAMEORIGIN",
          },
        });
      }
      if (u === "http://boulangerie-dupont.fr/") {
        return new env.Response(null, {
          status: 301,
          headers: { location: "https://boulangerie-dupont.fr/" },
        });
      }
      if (u === "https://boulangerie-dupont.fr/robots.txt") {
        return new env.Response(
          "User-agent: *\nDisallow: /admin/\nSitemap: https://boulangerie-dupont.fr/mon-plan.xml\n",
          { status: 200, headers: { "content-type": "text/plain" } },
        );
      }
      if (u === "https://boulangerie-dupont.fr/mon-plan.xml") {
        return new env.Response(null, {
          status: 200,
          headers: { "content-type": "application/xml" },
        });
      }
      if (isWeighing(req)) return sizeResponse(50000);
      return new env.Response("Not found", { status: 404 });
    });

    const out = await runCollect("https://boulangerie-dupont.fr");
    assert.equal(out.ok, true);
    const f = out.facts;

    assert.ok(seenAgents.has(USER_AGENT));
    assert.equal(f.finalUrl, "https://boulangerie-dupont.fr/");
    assert.equal(f.status, 200);
    assert.deepEqual(f.redirects, []);
    assert.equal(f.httpRedirectsToHttps, true);

    assert.deepEqual(f.headers, {
      hsts: true,
      nosniff: true,
      frameProtection: true,
      compression: false,
    });

    assert.equal(f.html.lang, "fr");
    assert.equal(f.html.title, "Boulangerie & Pâtisserie Dupont");
    assert.equal(f.html.titleCount, 1);
    assert.equal(f.html.description, "Pains au levain et viennoiseries à Mulhouse.");
    assert.equal(f.html.viewport, "width=device-width, initial-scale=1");
    assert.equal(f.html.canonical, "https://boulangerie-dupont.fr/site/accueil");
    assert.equal(f.html.robotsMeta, "index, follow");
    assert.deepEqual(f.html.h1, ["Boulangerie Dupont"]);
    assert.deepEqual(f.html.headingLevels, [1, 2, 3]);
    assert.deepEqual(f.html.og, {
      title: "Boulangerie Dupont",
      description: "Artisan boulanger",
      image: "https://boulangerie-dupont.fr/site/images/partage.jpg",
    });
    assert.equal(f.html.favicon, "https://boulangerie-dupont.fr/favicon.ico");
    assert.equal(f.html.generator, "WordPress 6.7");
    assert.equal(f.html.truncated, false);
    assert.equal(f.html.jsRendered, false);
    // Le texte de <script> et <style> est exclu, seul le texte visible est compté.
    assert.ok(f.html.textLength > 80 && f.html.textLength < 280, `textLength=${f.html.textLength}`);

    // 5 images au total (incluant data: et logo) :
    // - 1 sans attribut alt (srcset) ; alt="" est valide -> missingAlt === 1
    // - 1 sans width/height (ancien.jpg) -> withoutDimensions === 1
    assert.deepEqual(f.html.images, { total: 5, missingAlt: 1, withoutDimensions: 1 });

    // Liens : 7 au total, seul /vide n'a aucun nom accessible.
    assert.deepEqual(f.html.links, { total: 7, withoutName: 1 });
    // Boutons : 3 au total, 1 vide.
    assert.deepEqual(f.html.buttons, { total: 3, withoutName: 1 });
    // Champs : hidden/submit/button ignorés -> 3 champs (text englobé, email label après, textarea sans label).
    assert.deepEqual(f.html.fields, { total: 3, withoutLabel: 1 });

    assert.equal(f.html.mixedContent, 1);
    assert.equal(f.html.legalLink?.text, "Mentions légales");
    assert.equal(f.html.privacyLink?.text, "Confidentialité");
    assert.equal(f.html.contactLink?.text, "Nous trouver");
    assert.equal(f.html.phone, true);
    assert.equal(f.html.email, true);
    assert.equal(f.html.form, true);
    assert.deepEqual(f.html.trackers, ["Google Analytics"]);
    assert.equal(f.html.consentTool, "Axeptio");

    // Ressources : style.css + pain.jpg + tarte.jpg (srcset avec virgule!) + ancien.jpg + logo.png + 2 scripts = 7 (data: ignoré)
    assert.equal(f.resources.found, 7);
    assert.equal(f.resources.measured, 7);
    assert.equal(f.resources.totalBytes, 7 * 50000);
    assert.ok(
      f.resources.items.some((i) => i.url === "https://boulangerie-dupont.fr/site/images/w_400,q_80/tarte.jpg"),
    );

    assert.equal(f.robotsTxt, true);
    assert.equal(f.robotsBlocksAll, false);
    assert.equal(f.sitemap, true);
  });

  it("décode correctement une page windows-1252 déclarée uniquement par <meta charset>", async () => {
    // "Café d’or" et "Mentions légales" encodés en octets windows-1252 (0xe9 = é, 0x92 = ’).
    const enc = (s) => [...new TextEncoder().encode(s)];
    const bytes = new Uint8Array([
      ...enc('<!doctype html><html><head><meta charset="windows-1252"><title>Caf'),
      0xe9,
      ...enc(" d"),
      0x92,
      ...enc('or</title></head><body><h1>P'),
      0xe2,
      ...enc('tisserie</h1><a href="/infos">Mentions l'),
      0xe9,
      ...enc("gales</a></body></html>"),
    ]);

    env.setOutbound((req) => {
      if (req.url === "https://vieux-site.fr/") {
        return new env.Response(bytes, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return new env.Response("", { status: 404 });
    });

    const out = await runCollect("https://vieux-site.fr/");
    assert.equal(out.ok, true);
    assert.equal(out.facts.html.title, "Café d’or");
    assert.deepEqual(out.facts.html.h1, ["Pâtisserie"]);
    assert.equal(out.facts.html.legalLink?.text, "Mentions légales");
  });

  it("coupe une page HTML de plus de 1 Mo et marque html.truncated = true", async () => {
    const chunkText = "<p>Bonjour depuis notre boutique artisanale de Mulhouse.</p>\n";
    const bigBody =
      "<!doctype html><html lang='fr'><head><title>Grosse page</title></head><body>" +
      chunkText.repeat(22000) +
      "</body></html>";
    assert.ok(Buffer.byteLength(bigBody) > 1024 * 1024);

    env.setOutbound((req) => {
      if (req.url === "https://grosse-page.fr/") {
        return new env.Response(bigBody, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      return new env.Response("", { status: 404 });
    });

    const out = await runCollect("https://grosse-page.fr/");
    assert.equal(out.ok, true);
    assert.equal(out.facts.html.bytes, 1024 * 1024);
    assert.equal(out.facts.html.truncated, true);
    assert.equal(out.facts.html.title, "Grosse page");
  });

  it("plafonne à 25 ressources, 40 sous-requêtes au total et 5 requêtes simultanées sur une page de 200 images", async () => {
    let totalRequests = 0;
    let inFlight = 0;
    let maxInFlight = 0;

    const imgs = Array.from(
      { length: 200 },
      (_, i) => `<img src="/img/photo-${i}.jpg" alt="Photo ${i}" width="400" height="300">`,
    ).join("");
    const html = `<!doctype html><html><head><title>Galerie</title></head><body>${imgs}</body></html>`;

    env.setOutbound(async (req) => {
      totalRequests += 1;
      if (req.url === "https://galerie-photo.fr/") {
        return new env.Response(html, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      if (isWeighing(req) && req.url.includes("/img/photo-")) {
        inFlight += 1;
        if (inFlight > maxInFlight) maxInFlight = inFlight;
        await new Promise((r) => setTimeout(r, 15));
        inFlight -= 1;
        return sizeResponse(12345);
      }
      return new env.Response("", { status: 404 });
    });

    const out = await runCollect("https://galerie-photo.fr/");
    assert.equal(out.ok, true);
    assert.equal(out.facts.resources.found, 200);
    assert.equal(out.facts.resources.items.length, 25);
    assert.equal(out.facts.resources.measured, 25);
    assert.ok(totalRequests <= 40, `attendu <= 40 sous-requêtes, reçu ${totalRequests}`);
    assert.ok(maxInFlight <= 5, `attendu <= 5 requêtes simultanées, reçu ${maxInFlight}`);
    assert.ok(maxInFlight >= 2, `attendu du parallélisme (>= 2), reçu ${maxInFlight}`);
  });

  it("met bytes = null quand la taille est refusée ou absente", async () => {
    const html = `<!doctype html><html><head><title>Test HEAD</title></head><body>
      <img src="/refuse.jpg" alt="Refusé" width="100" height="100">
      <img src="/sans-taille.jpg" alt="Sans taille" width="100" height="100">
      <img src="/ok.jpg" alt="OK" width="100" height="100">
    </body></html>`;

    env.setOutbound((req) => {
      if (req.url === "https://head-test.fr/") {
        return new env.Response(html, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (req.url.endsWith("/refuse.jpg")) {
        return new env.Response(null, { status: 405 });
      }
      if (req.url.endsWith("/sans-taille.jpg")) {
        return new env.Response(null, { status: 200 });
      }
      if (req.url.endsWith("/ok.jpg")) {
        return sizeResponse(4096);
      }
      return new env.Response("", { status: 404 });
    });

    const out = await runCollect("https://head-test.fr/");
    assert.equal(out.ok, true);
    const byUrl = new Map(out.facts.resources.items.map((i) => [i.url, i.bytes]));
    assert.equal(byUrl.get("https://head-test.fr/refuse.jpg"), null);
    assert.equal(byUrl.get("https://head-test.fr/sans-taille.jpg"), null);
    assert.equal(byUrl.get("https://head-test.fr/ok.jpg"), 4096);
    assert.equal(out.facts.resources.measured, 1);
    assert.equal(out.facts.resources.totalBytes, 4096);
  });

  it("bloque une redirection vers une IP privée ou localhost", async () => {
    let hitInternal = false;
    env.setOutbound((req) => {
      if (req.url === "https://piege.fr/") {
        return new env.Response(null, {
          status: 302,
          headers: { location: "http://127.0.0.1/admin" },
        });
      }
      if (req.url === "https://piege-local.fr/") {
        return new env.Response(null, {
          status: 301,
          headers: { location: "http://localhost./secret" },
        });
      }
      hitInternal = true;
      return new env.Response("SECRET", { status: 200 });
    });

    const r1 = await runCollect("https://piege.fr/");
    assert.deepEqual(r1, { ok: false, code: "BLOCKED_HOST" });

    const r2 = await runCollect("https://piege-local.fr/");
    assert.deepEqual(r2, { ok: false, code: "BLOCKED_HOST" });
    assert.equal(hitInternal, false);
  });

  it("détecte les boucles de redirections et les chaînes de plus de 5 redirections", async () => {
    env.setOutbound((req) => {
      if (req.url === "https://boucle.fr/a") {
        return new env.Response(null, { status: 302, headers: { location: "/b" } });
      }
      if (req.url === "https://boucle.fr/b") {
        return new env.Response(null, { status: 302, headers: { location: "/a" } });
      }
      const m = /^https:\/\/longue\.fr\/(\d+)$/.exec(req.url);
      if (m) {
        const n = Number(m[1]);
        return new env.Response(null, { status: 302, headers: { location: `/${n + 1}` } });
      }
      return new env.Response("", { status: 404 });
    });

    const loop = await runCollect("https://boucle.fr/a");
    assert.deepEqual(loop, { ok: false, code: "TOO_MANY_REDIRECTS" });

    const chain = await runCollect("https://longue.fr/0");
    assert.deepEqual(chain, { ok: false, code: "TOO_MANY_REDIRECTS" });
  });

  it("refuse les pages anti-robot (401/403/429/503, Cloudflare challenge, DataDome)", async () => {
    env.setOutbound((req) => {
      if (req.url === "https://cf-header.fr/") {
        return new env.Response("<html><body>Checking</body></html>", {
          status: 200,
          headers: { "content-type": "text/html", "cf-mitigated": "challenge" },
        });
      }
      if (req.url === "https://cf-html.fr/") {
        return new env.Response(
          '<html><head><title>Just a moment...</title></head><body><div id="challenge-running"></div><script src="/cdn-cgi/challenge-platform/h/b/orchestrate"></script></body></html>',
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (req.url === "https://datadome.fr/") {
        return new env.Response(
          '<html><body><iframe src="https://geo.captcha-delivery.com/captcha/?initialCid=1"></iframe></body></html>',
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (req.url === "https://interdit.fr/") {
        return new env.Response("Forbidden", { status: 403, headers: { "content-type": "text/html" } });
      }
      if (req.url === "https://trop.fr/") {
        return new env.Response("Too many requests", { status: 429 });
      }
      return new env.Response("Unavailable", { status: 503 });
    });

    for (const u of [
      "https://cf-header.fr/",
      "https://cf-html.fr/",
      "https://datadome.fr/",
      "https://interdit.fr/",
      "https://trop.fr/",
      "https://indispo.fr/",
    ]) {
      assert.deepEqual(await runCollect(u), { ok: false, code: "REFUSED" }, `devrait refuser ${u}`);
    }
  });

  it("détecte jsRendered sur une page vide remplie par JS mais pas sur une petite page statique", async () => {
    env.setOutbound((req) => {
      if (req.url === "https://spa-vide.fr/") {
        return new env.Response(
          '<!doctype html><html><head><title>Mon App</title></head><body><div id="root"></div><noscript>Activez JavaScript</noscript><script type="module" src="/assets/index.js"></script></body></html>',
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (req.url === "https://petit-statique.fr/") {
        return new env.Response(
          "<!doctype html><html><head><title>Chez Paul</title></head><body><h1>Chez Paul</h1><p>Ouvert du mardi au samedi, 8h-19h.</p></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      return new env.Response("", { status: 404 });
    });

    const spa = await runCollect("https://spa-vide.fr/");
    assert.equal(spa.ok, true);
    assert.equal(spa.facts.html.jsRendered, true);

    const statique = await runCollect("https://petit-statique.fr/");
    assert.equal(statique.ok, true);
    assert.equal(statique.facts.html.jsRendered, false);
  });

  it("gère NOT_HTML, HTTP_ERROR, UNREACHABLE, TIMEOUT et le repli https -> http sans protocole", async () => {
    env.setOutbound(async (req) => {
      if (req.url === "https://json.fr/") {
        return new env.Response('{"a":1}', {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (req.url === "https://erreur404.fr/") {
        return new env.Response("Introuvable", {
          status: 404,
          headers: { "content-type": "text/html" },
        });
      }
      if (req.url === "https://injoignable.fr/") {
        return networkErrorResponse();
      }
      if (req.url === "https://lent.fr/") {
        await new Promise((r) => setTimeout(r, 300));
        return new env.Response("<html><body>Tard</body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (req.url === "https://seulement-http.fr/") {
        return networkErrorResponse();
      }
      if (req.url === "http://seulement-http.fr/") {
        return new env.Response("<html><head><title>Ancien site</title></head><body><h1>Bonjour</h1></body></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      return new env.Response("", { status: 404 });
    });

    assert.deepEqual(await runCollect("https://json.fr/"), { ok: false, code: "NOT_HTML" });
    assert.deepEqual(await runCollect("https://erreur404.fr/"), { ok: false, code: "HTTP_ERROR" });
    assert.deepEqual(await runCollect("https://injoignable.fr/"), { ok: false, code: "UNREACHABLE" });
    assert.deepEqual(await runCollect("https://lent.fr/", "&pageTimeoutMs=60"), {
      ok: false,
      code: "TIMEOUT",
    });

    const fallback = await runCollect("seulement-http.fr");
    assert.equal(fallback.ok, true);
    assert.equal(fallback.facts.finalUrl, "http://seulement-http.fr/");
    assert.equal(fallback.facts.httpRedirectsToHttps, false);
  });

  it("détecte robotsBlocksAll et les traceurs/outils de consentement courants", async () => {
    const html = `<!doctype html><html><head><title>Traceurs</title></head><body>
      <script src="https://connect.facebook.net/en_US/fbevents.js"></script>
      <script src="https://analytics.tiktok.com/i18n/pixel/events.js"></script>
      <script src="https://static.hotjar.com/c/hotjar-123.js"></script>
      <script>window.tarteaucitron.init({ privacyUrl: "" });</script>
      <p>Contenu</p>
    </body></html>`;

    env.setOutbound((req) => {
      if (req.url === "https://bloque-robots.fr/") {
        return new env.Response(html, {
          status: 200,
          headers: { "content-type": "text/html" },
        });
      }
      if (req.url === "https://bloque-robots.fr/robots.txt") {
        return new env.Response("User-agent: *\nDisallow: /\n", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      }
      return new env.Response("", { status: 404 });
    });

    const out = await runCollect("https://bloque-robots.fr/");
    assert.equal(out.ok, true);
    assert.equal(out.facts.robotsTxt, true);
    assert.equal(out.facts.robotsBlocksAll, true);
    assert.equal(out.facts.sitemap, false);
    assert.equal(out.facts.html.consentTool, "Tarteaucitron");
    assert.deepEqual(
      out.facts.html.trackers.sort(),
      ["Hotjar", "Meta Pixel", "TikTok Pixel"],
    );
  });

  it("traite les codes 52x et 530 de Cloudflare comme un site injoignable", async () => {
    env.setOutbound(() => new Response("error code: 1016", { status: 530 }));
    assert.equal((await runCollect("site-inconnu.fr")).code, "UNREACHABLE");
    env.setOutbound(() => new Response("", { status: 522 }));
    assert.equal((await runCollect("site-lent.fr")).code, "TIMEOUT");
  });

  it("ne prend pas une barre de recherche pour un formulaire de contact", async () => {
    const page = (field) => () =>
      new Response(`<!doctype html><title>Test</title><body><form>${field}</form></body>`, {
        headers: { "content-type": "text/html" },
      });
    env.setOutbound(page('<input type="search" name="q">'));
    assert.equal((await runCollect("https://recherche.fr")).facts.html.form, false);
    env.setOutbound(page('<textarea name="message"></textarea>'));
    assert.equal((await runCollect("https://message.fr")).facts.html.form, true);
  });

  it("pèse les images même quand la page a beaucoup de scripts", async () => {
    const scripts = Array.from({ length: 40 }, (_, i) => `<script src="/s${i}.js"></script>`).join("");
    env.setOutbound((request) =>
      isWeighing(request)
        ? sizeResponse(1000)
        : new Response(`<!doctype html><body>${scripts}<img src="/photo.jpg" alt=""></body>`, {
            headers: { "content-type": "text/html" },
          }),
    );
    const { facts } = await runCollect("https://scripts.fr");
    assert.equal(facts.resources.items.length, 25);
    assert.ok(facts.resources.items.some((item) => item.type === "image"));
  });
});

describe("Compression", () => {
  let env;
  before(async () => { env = await createTestWorker("collect"); });
  after(async () => { await env?.dispose(); });

  async function compressionOf(headers, query = "") {
    env.setOutbound(() => new Response("<!doctype html><title>Test</title>", { headers: { "content-type": "text/html", ...headers } }));
    const response = await env.dispatch(`/?url=https%3A%2F%2Fcompression.fr${query}`);
    return (await response.json()).facts.headers.compression;
  }

  it("vu depuis Cloudflare, ne reproche rien à un site servi par Cloudflare", async () => {
    assert.equal(await compressionOf({ server: "cloudflare" }, "&viaCloudflare=1"), null);
    assert.equal(await compressionOf({ server: "nginx" }, "&viaCloudflare=1"), false);
  });

  it("vu d'ailleurs, l'absence de compression est un vrai fait", async () => {
    assert.equal(await compressionOf({ server: "cloudflare" }), false);
  });
});
