// Action GitHub : lit les entrées, lance l'analyse, remplit le résumé, les annotations et les sorties.

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { audit as defaultAudit } from "../audit.js";
import { RULE_IDS } from "../rules/index.js";
import { parseArgs } from "./args.js";
import { renderBadge } from "./badge.js";
import { escapeWorkflowData, formatAnnotation, writeGithubOutput, writeStepSummary } from "./github.js";
import { getCliMessages } from "./messages.js";
import { judge, renderReport } from "./render.js";
import { auditErrorMessage, checkUsage } from "./run.js";

// GitHub transmet l'entrée « min-score » dans la variable INPUT_MIN-SCORE.
function readInput(env, name) {
  return (env[`INPUT_${name.toUpperCase()}`] ?? "").trim();
}

// Les entrées passent par le même analyseur que la ligne de commande : mêmes règles, mêmes messages.
function parseInputs(env) {
  const argv = [];
  for (const name of ["lang", "min-score", "fail-on", "ignore"]) {
    const value = readInput(env, name);
    if (value) argv.push(`--${name}=${value}`);
  }
  const allowLocal = readInput(env, "allow-local").toLowerCase();
  if (allowLocal === "true") argv.push("--allow-local");
  else if (allowLocal !== "" && allowLocal !== "false") {
    const texts = getCliMessages(readInput(env, "lang")).errors;
    return { ok: false, error: texts.invalidBool("allow-local", allowLocal) };
  }
  const url = readInput(env, "url");
  if (url) argv.push("--", url);
  return parseArgs(argv, RULE_IDS);
}

function annotate(report, failOn, print) {
  for (const finding of report.findings.filter(({ status }) => status === "problem")) {
    const level = failOn.includes(finding.id) ? "error" : "warning";
    print(formatAnnotation(level, finding.title, `${finding.detail} ${finding.fix}`));
  }
}

// Le texte du site ne doit pas pouvoir lancer une commande GitHub (« ::add-mask:: »…) :
// elles sont suspendues pendant l'affichage, jusqu'à un mot de passe tiré au hasard.
function printSafely(text, print) {
  const token = crypto.randomBytes(16).toString("hex");
  print(`::stop-commands::${token}`);
  print(text);
  print(`::${token}::`);
}

async function writeFiles(report, options, env) {
  const inWorkspace = (file) => path.resolve(env.GITHUB_WORKSPACE || process.cwd(), file);
  const json = path.join(env.RUNNER_TEMP || os.tmpdir(), `constat-${crypto.randomUUID()}.json`);
  fs.writeFileSync(json, await renderReport(report, "json", options));

  const html = readInput(env, "html-report");
  if (html) fs.writeFileSync(inWorkspace(html), await renderReport(report, "html", options));
  const badge = readInput(env, "badge");
  if (badge) fs.writeFileSync(inWorkspace(badge), renderBadge(report, options));
  return json;
}

function writeOutputs(report, json, env) {
  if (!env.GITHUB_OUTPUT) return;
  writeGithubOutput(env.GITHUB_OUTPUT, "score", report.score === null ? "" : String(report.score));
  writeGithubOutput(env.GITHUB_OUTPUT, "problems", String(report.counts.problem));
  writeGithubOutput(env.GITHUB_OUTPUT, "report", json, { forceDelimiter: true });
}

/**
 * @param {{ env?: object, print?: (line: string) => void, audit?: Function }} [io]
 * @returns {Promise<number>} le code de sortie
 */
export async function runAction(io = {}) {
  const { env = process.env, print = console.log, audit = defaultAudit } = io;
  const fail = (text, code) => {
    print(`::error title=Constat::${escapeWorkflowData(text)}`);
    return code;
  };

  const parsed = parseInputs(env);
  if (!parsed.ok) return fail(parsed.error, 2);
  const { options } = parsed;
  const texts = getCliMessages(options.lang).errors;
  const misuse = checkUsage(options, {}, texts);
  if (misuse) return fail(misuse, 2);

  let report;
  try {
    report = await audit(options.url, options);
  } catch (error) {
    return fail(auditErrorMessage(error, texts), 3);
  }

  printSafely(await renderReport(report, "text", { ...options, color: !env.NO_COLOR, width: 96 }), print);
  annotate(report, options.failOn, print);
  if (env.GITHUB_STEP_SUMMARY) {
    writeStepSummary(env.GITHUB_STEP_SUMMARY, await renderReport(report, "markdown", options));
  }
  try {
    writeOutputs(report, await writeFiles(report, options, env), env);
  } catch (error) {
    return fail(texts.writeFailed(error.path ?? "", error.code ?? error.message), 3);
  }

  const verdict = judge(report, options);
  for (const note of verdict.notes) print(`::warning title=Constat::${escapeWorkflowData(note)}`);
  for (const text of verdict.errors) fail(text);
  return verdict.code;
}
