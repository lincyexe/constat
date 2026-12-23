// Action GitHub : entrées, sorties, résumé, annotations et commandes glissées par le site.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { runAction } from "../lib/cli/action.js";
import { writeStepSummary } from "../lib/cli/github.js";
import { startSite } from "./helpers/site.js";

let site;
let folder;
let env;

before(async () => { site = await startSite(); });
after(() => site.close());
beforeEach((context) => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "constat-action-"));
  context.after?.(() => fs.rmSync(folder, { recursive: true, force: true }));
  env = {
    INPUT_URL: `http://${site.host}/`,
    "INPUT_ALLOW-LOCAL": "true",
    INPUT_IGNORE: "https,hsts,https-redirect",
    RUNNER_TEMP: folder,
    GITHUB_WORKSPACE: folder,
    GITHUB_OUTPUT: path.join(folder, "output"),
    GITHUB_STEP_SUMMARY: path.join(folder, "summary.md"),
  };
});

async function launch(extra = {}) {
  const lines = [];
  const code = await runAction({ env: { ...env, ...extra }, print: (line) => lines.push(line) });
  return { code, lines, log: lines.join("\n") };
}

test("Une bonne page : code 0, résumé, sorties, rapport JSON, badge", async () => {
  const { code } = await launch({ "INPUT_MIN-SCORE": "50", INPUT_BADGE: "constat.svg" });
  assert.equal(code, 0);
  assert.match(fs.readFileSync(env.GITHUB_STEP_SUMMARY, "utf8"), /^## Constat/);
  const output = fs.readFileSync(env.GITHUB_OUTPUT, "utf8");
  assert.match(output, /^score=\d+$/m);
  const [, delimiter, json] = output.match(/report<<(\S+)\n(.+)\n/);
  assert.match(delimiter, /^ghadelimiter_[0-9a-f]{32}$/);
  assert.equal(JSON.parse(fs.readFileSync(json, "utf8")).version, 1);
  assert.match(fs.readFileSync(path.join(folder, "constat.svg"), "utf8"), /^<svg/);
});

test("Une mauvaise page n'échoue que si un seuil est demandé", async () => {
  const url = { INPUT_URL: `http://${site.host}/bad` };
  const free = await launch(url);
  assert.equal(free.code, 0);
  assert.ok(free.lines.some((line) => line.startsWith("::warning title=")));

  const strict = await launch({ ...url, "INPUT_FAIL-ON": "image-alt" });
  assert.equal(strict.code, 1);
  assert.ok(strict.lines.some((line) => line.startsWith("::error title=")));
  assert.equal((await launch({ ...url, "INPUT_MIN-SCORE": "100" })).code, 1);
});

test("Le texte du site est affiché commandes suspendues", async () => {
  const { lines } = await launch({ INPUT_URL: `http://${site.host}/bad` });
  const token = lines[0].match(/^::stop-commands::([0-9a-f]{32})$/)[1];
  assert.equal(lines[2], `::${token}::`);
  // Après la reprise, seules nos annotations sont des commandes, une par ligne.
  for (const line of lines.slice(3)) assert.match(line, /^::(warning|error|notice) title=[^\n]*$/);
});

test("Entrées invalides et site injoignable : une erreur claire, jamais un succès", async () => {
  assert.equal((await launch({ INPUT_URL: "" })).code, 2);
  assert.equal((await launch({ "INPUT_ALLOW-LOCAL": "yes" })).code, 2);
  assert.equal((await launch({ "INPUT_FAIL-ON": "nope" })).code, 2);
  const refused = await launch({ "INPUT_ALLOW-LOCAL": "false" });
  assert.equal(refused.code, 3);
  assert.match(refused.log, /^::error title=Constat::/);
});

test("Le résumé reste sous 1 Mo et le dit", () => {
  const file = path.join(folder, "big.md");
  assert.equal(writeStepSummary(file, "é".repeat(700_000)).truncated, true);
  assert.ok(fs.statSync(file).size <= 1024 * 1024);
  assert.match(fs.readFileSync(file, "utf8"), /truncated/);
});
