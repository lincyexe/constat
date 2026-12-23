// Standalone HTML report: complete, without network requests, and without running anything that comes from the site.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { test } from "node:test";
import { STROKES, renderHtml } from "../lib/html-report.js";
import { nodeDocument } from "../lib/html-report/document.js";
import { generateExampleReport } from "../scripts/make-example.mjs";
import { TEXTS } from "../web/js/texts.js";

const web = (path) => fs.readFileSync(new URL(`../web/${path}`, import.meta.url), "utf8");
const hash = (text) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
const HOSTILE = `</title></style></script><script>alert(1)</script><img src=x onerror="alert(1)">'"&`;

test("A complete page in each language, with every finding of the report", () => {
  for (const lang of ["en", "fr"]) {
    const report = generateExampleReport(lang);
    const html = renderHtml(report, { lang });
    assert.match(html, new RegExp(`^<!doctype html>\\n<html lang="${lang}">`));
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.ok(html.length < 200_000, `${html.length} octets`);
    assert.equal(html.match(/<details /g).length, report.findings.length);
    assert.doesNotMatch(html, /undefined|NaN|\[object/);
  }
});

test("No external resource; every link is absolute or internal", () => {
  const html = renderHtml(generateExampleReport("en"), { lang: "en" });
  assert.doesNotMatch(html, /<(?:img|link|iframe|object|embed)\b|<[^>]*\ssrc=|@import/);
  for (const [, url] of html.matchAll(/url\('([^']{0,30})/g)) assert.match(url, /^data:font\/woff2;base64,/);
  for (const [, href] of html.matchAll(/ href="([^"]*)"/g)) assert.match(href, /^(?:https:\/\/|#)/);
});

test("The CSP hashes match the script and the styles exactly", () => {
  const html = renderHtml(generateExampleReport("en"), { lang: "en" });
  const [, policy] = html.match(/Content-Security-Policy" content="([^"]+)"/);
  const [, script] = html.match(/<script>([^]*?)<\/script>/);
  const [, style] = html.match(/<style>([^]*?)<\/style>/);
  assert.ok(policy.includes(`script-src ${hash(script)}`));
  assert.ok(policy.includes(`style-src ${hash(style)}`));
  assert.ok(policy.startsWith("default-src 'none'"));
  // A style attribute would be blocked by this policy: the report must not contain any.
  assert.doesNotMatch(html, /\sstyle="/);
});

test("Hostile text stays text, wherever it appears", () => {
  const report = generateExampleReport("en");
  const finding = { ...report.findings[0], title: HOSTILE, detail: HOSTILE, evidence: [HOSTILE], why: HOSTILE, fix: HOSTILE };
  const html = renderHtml(
    { ...report, host: HOSTILE, verdict: HOSTILE, facts: { ...report.facts, generator: HOSTILE }, findings: [finding] },
    { lang: "en", author: HOSTILE },
  );
  assert.equal(html.match(/<script/g).length, 1);
  assert.doesNotMatch(html, /<img|<\/title><\/style>/);
  assert.equal(html.match(/<\/style>/g).length, 1);
});

test("The small document refuses dangerous code and addresses", () => {
  const link = nodeDocument.createElement("a");
  assert.throws(() => link.setAttribute("onclick", "alert(1)"));
  assert.throws(() => nodeDocument.createElement("a b"));
  for (const url of ["javascript:alert(1)", " javascript:alert(1)", "data:text/html,x", "//evil.example"]) link.setAttribute("href", url);
  assert.equal(String(link), "<a></a>");
});

test("Code inside advice keeps its straight quotes, so it can be copied as is", () => {
  const html = renderHtml(generateExampleReport("en"), { lang: "en" });
  assert.ok(html.includes("<code>loading=&quot;lazy&quot;</code>"));
});

test("The author line only appears when an author is given", () => {
  const report = generateExampleReport("en");
  assert.ok(renderHtml(report, { lang: "en", author: "Jane Doe" }).includes("Prepared by Jane Doe"));
  assert.ok(!renderHtml(report, { lang: "en" }).includes("Prepared by"));
});

test("The pen strokes are the same on the pages of the site and in the report", () => {
  for (const page of ["index.html", "en/index.html"]) {
    for (const [name, symbol] of Object.entries(STROKES)) assert.ok(web(page).includes(symbol), `${page} : ${name}`);
  }
});

test("The site has the same texts in both languages", () => {
  const keys = (value, prefix = "") => typeof value === "object"
    ? Object.entries(value).flatMap(([key, item]) => keys(item, `${prefix}.${key}`))
    : [prefix];
  assert.deepEqual(keys(TEXTS.en), keys(TEXTS.fr));
});

test("The excerpt on the home page matches the example report, in each language", () => {
  for (const [lang, page] of [["fr", "index.html"], ["en", "en/index.html"]]) {
    const { score, host } = generateExampleReport(lang);
    assert.ok(web(page).includes(`<strong>${score}</strong><span>/100</span>`), page);
    assert.ok(web(page).includes(`</span>${host}</p>`), page);
  }
});

test("Translated pages point to each other", () => {
  for (const [page, other] of [["index.html", "/en/"], ["en/index.html", "/"], ["methode.html", "/en/how-it-works"], ["en/how-it-works.html", "/methode"]]) {
    assert.ok(web(page).includes(`<a href="${other}" hreflang=`), page);
    assert.equal(web(page).match(/rel="alternate" hreflang=/g).length, 3, page);
  }
});

test("Unknown addresses have their own page, in each language, hidden from search engines", () => {
  for (const [page, lang, home] of [["404.html", "fr", "/"], ["en/404.html", "en", "/en/"]]) {
    assert.ok(web(page).includes(`<html lang="${lang}">`), page);
    assert.ok(web(page).includes('<meta name="robots" content="noindex">'), page);
    assert.ok(web(page).includes(`action="${home}"`), page);
  }
});

test("Every internal link and file of the website leads somewhere", () => {
  const pages = ["index.html", "methode.html", "404.html", "en/index.html", "en/how-it-works.html", "en/404.html"];
  for (const page of pages) {
    const links = [...web(page).matchAll(/(?:href|src|action)="(\/[^"]*)"/g)].map((match) => match[1]);
    assert.ok(links.length > 5, page);
    for (const link of links) {
      const [path, anchor] = link.replace(/\?[^#]*/, "").split("#");
      const file = path.endsWith("/") ? `${path}index.html` : /\.\w+$/.test(path) ? path : `${path}.html`;
      assert.doesNotThrow(() => web(file.slice(1)), `${page}: ${link}`);
      if (anchor) assert.ok(web(file.slice(1)).includes(`id="${anchor}"`), `${page}: ${link}`);
    }
  }
});
