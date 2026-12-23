import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractPageFacts } from "../lib/page.js";
import { collect } from "../lib/collect.js";
import { buildReport } from "../lib/report.js";
import { RULES_BY_ID } from "../lib/rules/index.js";
import { nodeDocument } from "../lib/html-report/document.js";
import { hasFrenchPhone } from "../lib/phone.js";
import { fetchReport } from "../web/js/api.js";
import { renderWith } from "../web/js/dom.js";
import { errorView } from "../web/js/error.js";
import { formatDate } from "../web/js/format.js";
import { reportView } from "../web/js/report.js";
import { makeGoodFacts } from "./fixtures/facts.js";

describe("Accuracy and interface fixes (defects 5 to 12, 14 and 15)", () => {
  it("5 — X-Robots-Tag aimed at another robot (GPTBot, bingbot) does not block Google", () => {
    const html = "<!doctype html><html lang='fr'><head><title>Boulangerie Martin — Mulhouse</title></head><body><h1>Bonjour</h1></body></html>";
    const parsed = extractPageFacts(html, {
      finalUrl: "https://shop.fr/",
      xRobotsTag: "GPTBot: noindex, nofollow",
    });
    const rule = RULES_BY_ID.indexable.evaluate(
      makeGoodFacts({ robotsBlocksAll: false, html: { robotsMeta: parsed.html.robotsMeta } }),
    );
    assert.equal(rule.status, "ok");

    // Same thing when the rule receives the raw string directly.
    assert.equal(
      RULES_BY_ID.indexable.evaluate(
        makeGoodFacts({ robotsBlocksAll: false, html: { robotsMeta: "bingbot: noindex" } }),
      ).status,
      "ok",
    );

    // However, googlebot: noindex does block Google.
    const blocked = extractPageFacts(html, {
      finalUrl: "https://shop.fr/",
      xRobotsTag: "GPTBot: noindex, googlebot: noindex",
    });
    assert.equal(
      RULES_BY_ID.indexable.evaluate(
        makeGoodFacts({ robotsBlocksAll: false, html: { robotsMeta: blocked.html.robotsMeta } }),
      ).status,
      "problem",
    );
  });

  it("6 — robots.txt: Crawl-delay does not split groups (like Google), /* and /$ block, timeout -> null", async () => {
    const runRobots = async (robotsResFactory) => {
      const fakeFetch = async (url, init) => {
        if (url === "https://shop.fr/robots.txt") return robotsResFactory(init);
        if (url === "https://shop.fr/") {
          return new Response("<!doctype html><html><body><h1>Hi</h1></body></html>", {
            status: 200,
            headers: { "content-type": "text/html" },
          });
        }
        return new Response("", { status: 404 });
      };
      return collect("https://shop.fr/", { fetch: fakeFetch, resourceTimeoutMs: 60 });
    };

    const crawlDelay = await runRobots(
      () => new Response("User-agent: *\nCrawl-delay: 10\n\nUser-agent: GPTBot\nDisallow: /\n", {
        status: 200,
        headers: { "content-type": "text/plain" },
      }),
    );
    assert.equal(crawlDelay.robotsBlocksAll, true);

    const starWildcard = await runRobots(
      () => new Response("User-agent: *\nDisallow: /*\n", {
        status: 200,
        headers: { "content-type": "text/plain" },
      }),
    );
    assert.equal(starWildcard.robotsBlocksAll, true);

    const rootDollar = await runRobots(
      () => new Response("User-agent: *\nDisallow: /$\n", {
        status: 200,
        headers: { "content-type": "text/plain" },
      }),
    );
    assert.equal(rootDollar.robotsBlocksAll, true);

    const dripping = await runRobots((init) => {
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("User-agent: *\n"));
          init.signal.addEventListener("abort", () => {
            controller.error(new DOMException("Timeout", "AbortError"));
          });
        },
      });
      return new Response(stream, { status: 200, headers: { "content-type": "text/plain" } });
    });
    assert.equal(dripping.robotsBlocksAll, null);
  });

  it("7 — minified HTML5: an unquoted attribute ending with '/' is not self-closing", () => {
    const html =
      "<!doctype html><html lang=fr><head><base href=https://boulangerie.fr/boutique/>" +
      "<title>Boulangerie Martin</title></head><body>" +
      "<a href=https://boulangerie.fr/contact/>Nous contacter</a>" +
      "<a href=/p/42/>Mentions légales</a>" +
      "<img src=pain.jpg alt='Pain' width=400 height=300>" +
      "</body></html>";

    const parsed = extractPageFacts(html, { finalUrl: "https://boulangerie.fr/" });
    assert.deepEqual(parsed.html.links, { total: 2, withoutName: 0 });
    assert.equal(parsed.html.legalLink?.text, "Mentions légales");
    assert.equal(parsed.html.contactLink?.href, "https://boulangerie.fr/contact/");
    assert.equal(parsed.resources[0]?.url, "https://boulangerie.fr/boutique/pain.jpg");
  });

  it("8 — decodes HTML entities (&amp;) in URL attributes", () => {
    const html = `<!doctype html><html lang="fr"><head>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lato&amp;display=swap">
      <link rel="canonical" href="https://shop.fr/?page=home&amp;lang=fr">
      <meta property="og:image" content="https://cdn.shopify.com/img.jpg?v=1&amp;width=1200">
    </head><body>
      <img src="https://shop.fr/_next/image?url=%2Fhero.jpg&amp;w=1200&amp;q=75" alt="Hero" width="1200" height="800">
      <a href="/index.php?p=legal&amp;lang=fr">Mentions légales</a>
    </body></html>`;

    const parsed = extractPageFacts(html, { finalUrl: "https://shop.fr/" });
    const urls = parsed.resources.map((r) => r.url);
    assert.ok(urls.includes("https://fonts.googleapis.com/css2?family=Lato&display=swap"));
    assert.ok(urls.includes("https://shop.fr/_next/image?url=%2Fhero.jpg&w=1200&q=75"));
    assert.equal(parsed.html.canonical, "https://shop.fr/?page=home&lang=fr");
    assert.equal(parsed.html.og.image, "https://cdn.shopify.com/img.jpg?v=1&width=1200");
    assert.equal(parsed.html.legalLink?.href, "https://shop.fr/index.php?p=legal&lang=fr");
  });

  it("9 — <svg> icons: <svg><title> and a child aria-label name links/buttons/H1 without skewing titleCount", () => {
    const html1 = `<!doctype html><html lang="fr"><head><title>Boulangerie Martin — Mulhouse</title></head><body>
      <h1><svg viewBox="0 0 100 20"><title>Boulangerie Martin</title><path d="M0 0"/></svg></h1>
      <button><svg viewBox="0 0 24 24"><title>Ouvrir le menu</title><path d="M0 0"/></svg></button>
      <a href="/instagram"><svg role="img" aria-label="Instagram" viewBox="0 0 24 24"></svg></a>
      <a href="/facebook"><i class="fa fa-facebook" aria-label="Facebook"></i></a>
      <a href="/deco"><svg aria-hidden="true"></svg></a>
    </body></html>`;
    const p1 = extractPageFacts(html1, { finalUrl: "https://shop.fr/" });
    assert.deepEqual(p1.html.h1, ["Boulangerie Martin"]);
    assert.equal(p1.html.buttons.withoutName, 0);
    assert.equal(p1.html.links.withoutName, 1, "only the link with a nameless aria-hidden icon should lack a name");

    // HTML5 without an explicit <body> tag + <svg><title>
    const html2 = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Boulangerie Martin — Mulhouse</title>
      <header><a href="/"><svg><title>Logo</title></svg></a></header>
      <main><h1>Bienvenue</h1></main>`;
    const p2 = extractPageFacts(html2, { finalUrl: "https://shop.fr/" });
    assert.equal(p2.html.titleCount, 1);
  });

  it("10 — frame-protection: rejects CSP frame-ancestors * and accepts multiple XFO/CSP headers", async () => {
    const checkHeaders = async (headers) => {
      const fakeFetch = async (url) => {
        if (url === "https://shop.fr/") {
          return new Response("<!doctype html><html><body><h1>Hi</h1></body></html>", { status: 200, headers });
        }
        return new Response("", { status: 404 });
      };
      return (await collect("https://shop.fr/", { fetch: fakeFetch })).headers.frameProtection;
    };

    assert.equal(
      await checkHeaders({ "content-type": "text/html", "content-security-policy": "frame-ancestors *" }),
      false,
    );
    assert.equal(
      await checkHeaders({ "content-type": "text/html", "content-security-policy": "frame-ancestors https:" }),
      false,
    );

    const dupXfo = new Headers({ "content-type": "text/html" });
    dupXfo.append("x-frame-options", "SAMEORIGIN");
    dupXfo.append("x-frame-options", "SAMEORIGIN");
    assert.equal(await checkHeaders(dupXfo), true);

    const twoCsp = new Headers({ "content-type": "text/html" });
    twoCsp.append("content-security-policy", "default-src 'self'");
    twoCsp.append("content-security-policy", "frame-ancestors 'none'");
    assert.equal(await checkHeaders(twoCsp), true);
  });

  it("11 — detects common French phone numbers and emails without false positives on dates or prices", () => {
    for (const ok of [
      "+33-3-89-12-34-56",
      "+33.3.89.12.34.56",
      "+33\u202f6\u202f12\u202f34\u202f56\u202f78",
      "03/89/12/34/56",
      "03 - 89 - 12 - 34 - 56",
    ]) {
      assert.equal(hasFrenchPhone(ok), true, `should recognize ${ok}`);
    }

    for (const ko of [
      "Date : 03/12/2026",
      "Le 03/12/2026 14h30",
      "Le 03.12.2026 14h30",
      "Le 03-12-2026 14h30",
      "Prix : 01 234,50 €",
    ]) {
      assert.equal(hasFrenchPhone(ko), false, `should not recognize ${ko}`);
    }

    const htmlPhoneEntities =
      `<!doctype html><body><div id="page"><p>03&#160;89&#160;12&#160;34&#160;56</p></div></body>`;
    assert.equal(extractPageFacts(htmlPhoneEntities, { finalUrl: "https://shop.fr/" }).html.phone, true);

    const htmlSplitSpans =
      `<!doctype html><body><div id="page"><span>03</span> <span>89</span> <span>12</span> <span>34</span> <span>56</span></div></body>`;
    assert.equal(extractPageFacts(htmlSplitSpans, { finalUrl: "https://shop.fr/" }).html.phone, true);

    const htmlEmailEntity = `<!doctype html><body><p>contact&#64;boulangerie.fr</p></body>`;
    assert.equal(extractPageFacts(htmlEmailEntity, { finalUrl: "https://shop.fr/" }).html.email, true);

    const htmlLinks = `<!doctype html><body>
      <a href="/p/1">Mentions obligatoires</a>
      <a href="/nous-ecrire">Nous écrire</a>
      <a href="/gestion-des-donnees">Gestion des données</a>
    </body>`;
    const pLinks = extractPageFacts(htmlLinks, { finalUrl: "https://shop.fr/" }).html;
    assert.ok(pLinks.legalLink);
    assert.ok(pLinks.contactLink);
    assert.ok(pLinks.privacyLink);
  });

  it("12 — does not count dns-prefetch/preconnect or <script type='text/plain'> as active trackers", () => {
    const html = `<!doctype html><html lang="fr"><head>
      <link rel="dns-prefetch" href="//www.google-analytics.com">
      <link rel="preconnect" href="https://connect.facebook.net">
      <script type="text/plain" data-cookieconsent="statistics" src="https://www.googletagmanager.com/gtag/js?id=G-12345"></script>
    </head><body><h1>Bienvenue</h1></body></html>`;

    const parsed = extractPageFacts(html, { finalUrl: "https://shop.fr/" });
    assert.deepEqual(parsed.html.trackers, []);
    assert.equal(parsed.resources.length, 0);
  });

  it("14 — web/js interface: survives null/empty fields and tells a non-JSON server error apart", async () => {
    // 1. formatDate on "" and null
    assert.equal(formatDate(""), "");
    assert.equal(formatDate(null), "");

    // 2. api.js on a 502 HTML page, null JSON and JSON without .error
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () =>
        new Response("<html>502 Bad Gateway</html>", { status: 502, headers: { "content-type": "text/html" } });
      await assert.rejects(
        () => fetchReport("shop.fr", new AbortController().signal),
        (err) => err.code === "SERVER_ERROR" && err.message === "Constat ne répond pas pour le moment.",
      );

      globalThis.fetch = async () =>
        new Response("null", { status: 200, headers: { "content-type": "application/json" } });
      await assert.rejects(
        () => fetchReport("shop.fr", new AbortController().signal),
        (err) => err.code === "SERVER_ERROR",
      );

      globalThis.fetch = async () =>
        new Response('{"ok":false}', { status: 500, headers: { "content-type": "application/json" } });
      await assert.rejects(
        () => fetchReport("shop.fr", new AbortController().signal),
        (err) => err.code === "SERVER_ERROR",
      );
    } finally {
      globalThis.fetch = origFetch;
    }

    // 3. reportView & errorView in a minimal DOM
    class FakeNode {
      constructor(tag) {
        this.tagName = tag;
        this.attrs = {};
        this.children = [];
        this.textContent = "";
        this.style = { setProperty() {} };
      }
      setAttribute(k, v) { this.attrs[k] = String(v); }
      append(...nodes) { this.children.push(...nodes); }
      addEventListener() {}
    }
    const fakePage = {
      createElement: (t) => new FakeNode(t),
      createElementNS: (_ns, t) => new FakeNode(t),
      createTextNode: (text) => Object.assign(new FakeNode("#text"), { textContent: text }),
    };
        // buildReport({}) a url: "", redirects: null
    const emptyReport = buildReport({});
    emptyReport.findings[0].evidence = null;
    assert.doesNotThrow(() => renderWith(fakePage, "fr", () => reportView(emptyReport)));

    // A non-JSON server error does not mention the internet connection
    const errNode = renderWith(fakePage, "fr", () =>
      errorView({ code: "SERVER_ERROR", message: "Constat ne répond pas pour le moment." }, "shop.fr"));
    const allText = [];
    const collectText = (n) => {
      if (n.textContent) allText.push(n.textContent);
      for (const c of n.children || []) collectText(c);
    };
    collectText(errNode);
    const rendered = allText.join(" ");
    assert.ok(rendered.includes("Constat ne répond pas pour le moment"));
    assert.equal(rendered.toLowerCase().includes("connexion internet"), false);
  });

  it("15 — XHTML: self-closing <script ... /> only in application/xhtml+xml, xml:lang as a fallback everywhere", async () => {
    const xhtmlDoc =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="fr">' +
      '<head><title>Boulangerie Martin — Mulhouse</title><script type="text/javascript" src="/app.js" /></head>' +
      '<body><h1>Bienvenue</h1><a href="/mentions-legales">Mentions légales</a></body></html>';

    const runWithType = async (contentType) => {
      const fakeFetch = async (url) => {
        if (url === "https://xhtml-shop.fr/") {
          return new Response(xhtmlDoc, { status: 200, headers: { "content-type": contentType } });
        }
        return new Response("", { status: 404 });
      };
      return collect("https://xhtml-shop.fr/", { fetch: fakeFetch });
    };

    const asXhtml = await runWithType("application/xhtml+xml; charset=utf-8");
    assert.equal(asXhtml.html.lang, "fr");
    assert.deepEqual(asXhtml.html.h1, ["Bienvenue"]);
    assert.equal(asXhtml.html.legalLink?.text, "Mentions légales");

    // In text/html, a browser does not close <script ... />, but xml:lang is still read as a fallback on <html>.
    const asHtml = await runWithType("text/html; charset=utf-8");
    assert.equal(asHtml.html.lang, "fr");
    assert.deepEqual(asHtml.html.h1, []);
  });

  it("16 — error screen: suggests the command line when a site turns our server away, never with an unsafe address", () => {
    const testDocument = {
      ...nodeDocument,
      createElement: (tag) => Object.assign(nodeDocument.createElement(tag), { addEventListener() {} }),
    };
    const show = (code, site, lang = "en") =>
      renderWith(testDocument, lang, () => String(errorView({ code, message: "x" }, site)));

    assert.match(show("REFUSED", "python.org"), /<code>npx github:lincyexe\/constat python\.org<\/code>/);
    assert.match(show("HTTP_ERROR", " https://my-shop.com/en/ "), /constat https:\/\/my-shop\.com\/en\/<\/code>/);
    assert.match(show("REFUSED", "python.org", "fr"), /constat python\.org --lang fr<\/code>/);
    for (const code of ["TIMEOUT", "INVALID_URL", "RATE_LIMITED", "BLOCKED_HOST"]) {
      assert.doesNotMatch(show(code, "python.org"), /npx/, code);
    }
    for (const site of ["", "a.com;id", "a.com/$(id)", "a.com/`id`", "a.com|id", "a.com/&id", "a.com id", "a.com\nid", "-h", "--output=x", "a.com/?q=1"]) {
      assert.doesNotMatch(show("REFUSED", site), /npx/, site);
    }
  });
});
