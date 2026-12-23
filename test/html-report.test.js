// Rapport HTML autonome : complet, sans requête réseau, et sans rien exécuter de ce qui vient du site.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { test } from "node:test";
import { STROKES, renderHtml } from "../lib/html-report.js";
import { nodeDocument } from "../lib/html-report/document.js";
import { generateExampleReport } from "../scripts/make-example.mjs";
import { TEXTES } from "../web/js/textes.js";

const web = (path) => fs.readFileSync(new URL(`../web/${path}`, import.meta.url), "utf8");
const hash = (text) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
const HOSTILE = `</title></style></script><script>alert(1)</script><img src=x onerror="alert(1)">'"&`;

test("Une page complète dans chaque langue, avec chaque point du rapport", () => {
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

test("Aucune ressource extérieure ; tous les liens sont absolus ou internes", () => {
  const html = renderHtml(generateExampleReport("en"), { lang: "en" });
  assert.doesNotMatch(html, /<(?:img|link|iframe|object|embed)\b|<[^>]*\ssrc=|@import/);
  for (const [, url] of html.matchAll(/url\('([^']{0,30})/g)) assert.match(url, /^data:font\/woff2;base64,/);
  for (const [, href] of html.matchAll(/ href="([^"]*)"/g)) assert.match(href, /^(?:https:\/\/|#)/);
});

test("Les empreintes de la CSP correspondent exactement au script et aux styles", () => {
  const html = renderHtml(generateExampleReport("en"), { lang: "en" });
  const [, policy] = html.match(/Content-Security-Policy" content="([^"]+)"/);
  const [, script] = html.match(/<script>([^]*?)<\/script>/);
  const [, style] = html.match(/<style>([^]*?)<\/style>/);
  assert.ok(policy.includes(`script-src ${hash(script)}`));
  assert.ok(policy.includes(`style-src ${hash(style)}`));
  assert.ok(policy.startsWith("default-src 'none'"));
  // Un attribut style serait bloqué par cette règle : le rapport ne doit pas en contenir.
  assert.doesNotMatch(html, /\sstyle="/);
});

test("Un texte hostile reste du texte, où qu'il apparaisse", () => {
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

test("Le petit document refuse le code et les adresses dangereuses", () => {
  const link = nodeDocument.createElement("a");
  assert.throws(() => link.setAttribute("onclick", "alert(1)"));
  assert.throws(() => nodeDocument.createElement("a b"));
  for (const url of ["javascript:alert(1)", " javascript:alert(1)", "data:text/html,x", "//evil.example"]) link.setAttribute("href", url);
  assert.equal(String(link), "<a></a>");
});

test("Le code d'un conseil garde ses guillemets droits, pour être copié tel quel", () => {
  const html = renderHtml(generateExampleReport("en"), { lang: "en" });
  assert.ok(html.includes("<code>loading=&quot;lazy&quot;</code>"));
});

test("« Prepared by » n'apparaît que si un auteur est donné", () => {
  const report = generateExampleReport("en");
  assert.ok(renderHtml(report, { lang: "en", author: "Jane Doe" }).includes("Prepared by Jane Doe"));
  assert.ok(!renderHtml(report, { lang: "en" }).includes("Prepared by"));
});

test("Les traits de stylo sont les mêmes sur les pages du site et dans le rapport", () => {
  for (const page of ["index.html", "en/index.html"]) {
    for (const [name, symbol] of Object.entries(STROKES)) assert.ok(web(page).includes(symbol), `${page} : ${name}`);
  }
});

test("Le site a les mêmes textes dans les deux langues", () => {
  const keys = (value, prefix = "") => typeof value === "object"
    ? Object.entries(value).flatMap(([key, item]) => keys(item, `${prefix}.${key}`))
    : [prefix];
  assert.deepEqual(keys(TEXTES.en), keys(TEXTES.fr));
});

test("L'extrait de la page d'accueil correspond au rapport d'exemple, dans chaque langue", () => {
  for (const [lang, page] of [["fr", "index.html"], ["en", "en/index.html"]]) {
    const { score, host } = generateExampleReport(lang);
    assert.ok(web(page).includes(`<strong>${score}</strong><span>/100</span>`), page);
    assert.ok(web(page).includes(`</span>${host}</p>`), page);
  }
});

test("Les pages traduites se renvoient l'une à l'autre", () => {
  for (const [page, other] of [["index.html", "/en/"], ["en/index.html", "/"], ["methode.html", "/en/how-it-works"], ["en/how-it-works.html", "/methode"]]) {
    assert.ok(web(page).includes(`<a href="${other}" hreflang=`), page);
    assert.equal(web(page).match(/rel="alternate" hreflang=/g).length, 3, page);
  }
});
