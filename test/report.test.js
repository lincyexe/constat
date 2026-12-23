import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildReport, computeScore } from "../lib/report.js";
import { formatExampleJson, generateExampleReport } from "../scripts/make-example.mjs";
import { makeAllNullFacts, makeGoodFacts } from "./fixtures/facts.js";

const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("Score computed by hand on a small case (ok=1, improve=0.5, problem=0, unknown ignored)", () => {
  // Poids total = 3 + 2 + 2 + 1 + 2 = 10
  // Verifiable weight = 3 + 2 + 2 + 1 = 8 (>= 5, so it can be computed)
  // Weighted points = (1 * 3) + (0.5 * 2) + (0 * 2) + (1 * 1) = 5
  // Note attendue = Math.round(100 * 5 / 8) = Math.round(62.5) = 63
  const sample = [
    { weight: 3, status: "ok" },
    { weight: 2, status: "improve" },
    { weight: 2, status: "problem" },
    { weight: 1, status: "ok" },
    { weight: 2, status: "unknown" },
  ];
  assert.equal(computeScore(sample), 63);
});

test("Exact threshold: half of the weight must be verifiable to get a score", () => {
  // Total weight = 10: 4 verifiable (< 5) -> null; 5 verifiable (= 5) -> computed
  assert.equal(
    computeScore([
      { weight: 4, status: "ok" },
      { weight: 6, status: "unknown" },
    ]),
    null,
  );
  assert.equal(
    computeScore([
      { weight: 5, status: "ok" },
      { weight: 5, status: "unknown" },
    ]),
    100,
  );
});

test("Site parfait : note 100, aucun plafond, verdict au vert", () => {
  const report = buildReport(makeGoodFacts());
  assert.equal(report.version, 1);
  assert.equal(report.demo, false);
  assert.equal(report.score, 100);
  assert.equal(report.capped, null);
  assert.deepEqual(report.counts, { ok: 28, improve: 0, problem: 0, unknown: 0 });
  assert.match(report.verdict, /au vert/);
  for (const cat of report.categories) {
    assert.equal(cat.score, 100);
  }
});

test("Capped at 40 without HTTPS", () => {
  const report = buildReport(makeGoodFacts({ finalUrl: "http://commerce-test.example/" }));
  assert.equal(report.score, 40);
  assert.ok(report.capped);
  assert.equal(report.capped.max, 40);
  assert.match(report.capped.reason, /HTTPS/);
  assert.match(report.verdict, /plafonnée à 40\/100/);
});

test("Capped at 60 if the site is hidden from Google (robots.txt or noindex)", () => {
  const viaRobots = buildReport(makeGoodFacts({ robotsBlocksAll: true }));
  assert.equal(viaRobots.score, 60);
  assert.equal(viaRobots.capped?.max, 60);

  const viaMeta = buildReport(makeGoodFacts({ html: { robotsMeta: "noindex" } }));
  assert.equal(viaMeta.score, 60);
  assert.equal(viaMeta.capped?.max, 60);
});

test("Without HTTPS AND hidden from Google, the lowest cap (40) applies", () => {
  const report = buildReport(
    makeGoodFacts({ finalUrl: "http://commerce-test.example/", robotsBlocksAll: true }),
  );
  assert.equal(report.score, 40);
  assert.equal(report.capped?.max, 40);
});

test("Order of the findings: problem, improve, unknown, ok, then decreasing weight", () => {
  const report = buildReport(
    makeGoodFacts({
      finalUrl: "https://boulangerie-exemple.fr/", // French site: legal notice required
      headers: { hsts: false, frameProtection: null },
      html: {
        description: null, // problem, poids 2
        legalLink: null, // problem, poids 3
        lang: null, // problem, poids 1
        title: "Trop court", // improve, poids 3
      },
      sitemap: null, // unknown, poids 1
      httpRedirectsToHttps: null, // unknown, poids 2
    }),
  );

  const order = { problem: 0, improve: 1, unknown: 2, ok: 3 };
  for (let i = 1; i < report.findings.length; i += 1) {
    const prev = report.findings[i - 1];
    const curr = report.findings[i];
    const statusDiff = order[prev.status] - order[curr.status];
    assert.ok(
      statusDiff < 0 || (statusDiff === 0 && prev.weight >= curr.weight),
      `Wrong order between ${prev.id} (${prev.status}, ${prev.weight}) and ${curr.id} (${curr.status}, ${curr.weight})`,
    );
  }

  assert.equal(report.findings[0].id, "legal");
  assert.equal(report.findings[1].id, "description");
  assert.equal(report.findings[2].id, "lang");
});

test("Grammar of the verdict for 0, 1 and several findings", () => {
  const oneProblem = buildReport(makeGoodFacts({ html: { legalLink: null } }));
  assert.match(oneProblem.verdict, /1 point important mérite/);

  const twoProblems = buildReport(makeGoodFacts({ html: { legalLink: null, privacyLink: null } }));
  assert.match(twoProblems.verdict, /2 points importants méritent/);

  const oneImprove = buildReport(makeGoodFacts({ headers: { hsts: false } }));
  assert.match(oneImprove.verdict, /1 point reste à améliorer/);

  const twoImproves = buildReport(makeGoodFacts({ headers: { hsts: false, nosniff: false } }));
  assert.match(twoImproves.verdict, /2 points peuvent être améliorés/);

  const oneUnknown = buildReport(makeGoodFacts({ sitemap: null }));
  assert.match(oneUnknown.verdict, /1 point n'a pas pu être vérifié/);

  const twoUnknowns = buildReport(makeGoodFacts({ sitemap: null, headers: { hsts: null } }));
  assert.match(twoUnknowns.verdict, /2 points n'ont pas pu être vérifiés/);
});

test("Every fact null (or empty object / null): null score without an error", () => {
  for (const input of [makeAllNullFacts(), {}, null]) {
    const report = buildReport(input);
    assert.equal(report.score, null);
    assert.equal(report.capped, null);
    assert.deepEqual(report.counts, { ok: 0, improve: 0, problem: 0, unknown: 28 });
    assert.equal(report.findings.length, 28);
    assert.ok(report.verdict.length > 0);
    for (const cat of report.categories) {
      assert.equal(cat.score, null);
    }
  }
});

test("web/data/example.fr.json is identical to the output of scripts/make-example.mjs and valid", () => {
  const diskContent = readFileSync(resolve(ROOT_DIR, "web/data/example.fr.json"), "utf8");
  assert.equal(diskContent, formatExampleJson());

  const report = generateExampleReport();
  assert.equal(report.demo, true);
  assert.equal(report.url, "https://boulangerie-exemple.example/");
  assert.equal(report.host, "boulangerie-exemple.example");
  assert.ok(report.score >= 55 && report.score <= 65, `Score expected between 55 and 65, got ${report.score}`);
  assert.ok(report.counts.problem >= 3);
  assert.ok(report.counts.improve >= 4);
  assert.ok(report.counts.ok >= 10);
  assert.ok(report.counts.unknown >= 1 && report.counts.unknown <= 3);
});
