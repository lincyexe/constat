// Deux langues, un seul jugement : mêmes textes disponibles, même note, mêmes états.

import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { EXAMPLE_FACTS, formatExampleJson } from "../scripts/make-example.mjs";
import { SUPPORTED_LANGS, getTexts } from "../lib/i18n/index.js";
import { buildReport } from "../lib/report.js";
import { makeAllNullFacts, makeGoodFacts } from "./fixtures/facts.js";

const BAD_HTML = {
  title: null, description: null, lang: null, viewport: null, h1: 0, legalLink: null, privacyLink: null,
  contactLink: null, phone: false, email: false, form: false,
};
const CASES = {
  "bon site": makeGoodFacts(),
  "rien de vérifiable": makeAllNullFacts(),
  "commerce d'exemple": EXAMPLE_FACTS,
  "mauvaise page": makeGoodFacts({ finalUrl: "http://shop.com/", html: BAD_HTML, headers: { compression: false } }),
  "page tronquée": makeGoodFacts({ html: { ...BAD_HTML, truncated: true } }),
  "page en JavaScript": makeGoodFacts({ html: { ...BAD_HTML, jsRendered: true } }),
};

// Rend « a.b.c » pour chaque texte d'un catalogue.
function keysOf(value, prefix = "") {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, item]) => keysOf(item, prefix ? `${prefix}.${key}` : key));
}

test("Chaque langue a exactement les mêmes textes, et aucun n'est vide", () => {
  const reference = keysOf(getTexts("fr")).sort();
  for (const lang of SUPPORTED_LANGS) {
    assert.deepEqual(keysOf(getTexts(lang)).sort(), reference, lang);
    assert.ok(!JSON.stringify(getTexts(lang)).includes('""'), lang);
  }
  assert.throws(() => getTexts("xx"), /xx/);
});

test("La langue du rapport ne change ni la note, ni un état, ni une preuve chiffrée", () => {
  for (const [name, facts] of Object.entries(CASES)) {
    const shape = (lang) => {
      const report = buildReport(facts, { lang });
      return { score: report.score, max: report.capped?.max, findings: report.findings.map(({ id, status }) => [id, status]) };
    };
    assert.deepEqual(shape("en"), shape("fr"), name);
  }
});

test("Aucun mot français ne reste dans un rapport anglais, ni l'inverse", () => {
  const french = /[«»]|\b(?:votre|vous|pas|sur|les|des|une|est|aucun|aucune|trouvé|le|la)\b/i;
  const english = /\b(?:your|the|was|found|with|this|missing)\b/i;
  for (const [name, facts] of Object.entries(CASES)) {
    for (const [lang, forbidden] of [["en", french], ["fr", english]]) {
      const report = buildReport(facts, { lang });
      const texts = [report.verdict, report.capped?.reason ?? "", ...report.findings.flatMap((f) => [f.title, f.detail, f.why, f.fix])];
      for (const text of texts) {
        // Les citations de la page, le code et les noms de documents étrangers restent tels quels.
        const prose = text.replace(/<[^>]+>/g, "").replace(/"[^"]*"|«[^»]*»/g, "").replace(/Mentions légales/g, "");
        assert.doesNotMatch(prose, lang === "fr" ? forbidden : french, `${name}, ${lang} : ${text}`);
        assert.doesNotMatch(prose, /undefined|NaN|\[object/, `${name}, ${lang} : ${text}`);
      }
    }
  }
});

test("Pluriels anglais corrects", () => {
  const detail = (total, withoutAlt) =>
    buildReport(makeGoodFacts({ html: { images: { total, missingAlt: withoutAlt, withoutDimensions: 0 } } }), { lang: "en" })
      .findings.find(({ id }) => id === "image-alt").detail;
  assert.match(detail(1, 1), /\b1 image\b/);
  assert.doesNotMatch(detail(1, 1), /1 images/);
  assert.match(detail(9, 3), /\bimages\b/);
});

test("--ignore retire un point du rapport et de la note ; un identifiant inconnu est refusé", () => {
  const facts = makeGoodFacts({ html: { description: null } });
  const full = buildReport(facts, { lang: "en" });
  const lighter = buildReport(facts, { lang: "en", ignore: ["description"] });
  assert.equal(lighter.findings.length, 27);
  assert.ok(lighter.score > full.score);
  assert.throws(() => buildReport(facts, { ignore: ["nope"] }), /nope/);
});

test("Le rapport d'exemple anglais est à jour", () => {
  const file = new URL("../web/data/example.en.json", import.meta.url);
  assert.equal(fs.readFileSync(file, "utf8"), formatExampleJson("en"));
});
