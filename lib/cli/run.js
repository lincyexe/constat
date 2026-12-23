// Programme de la ligne de commande. Tout ce qui touche au monde extérieur est passé
// en paramètre, pour pouvoir être remplacé dans les tests.

import fs from "node:fs";
import { audit as defaultAudit } from "../audit.js";
import { AuditError } from "../collect.js";
import { RULE_IDS } from "../rules/index.js";
import { parseArgs } from "./args.js";
import { renderBadge } from "./badge.js";
import { getCliMessages } from "./messages.js";
import { judge, renderReport } from "./render.js";
import { cleanTerminalText } from "./sanitize.js";

export const EXIT = { OK: 0, THRESHOLD: 1, USAGE: 2, FAILED: 3 };

function readVersion() {
  const file = new URL("../../package.json", import.meta.url);
  return JSON.parse(fs.readFileSync(file, "utf8")).version;
}

function wantsColor(options, stdout, env) {
  if (options.noColor || options.output || env.NO_COLOR) return false;
  if (env.FORCE_COLOR && env.FORCE_COLOR !== "0") return true;
  return Boolean(stdout.isTTY) && env.TERM !== "dumb";
}

// « Analyse de … », affiché pendant l'attente puis effacé. Rien si stderr n'est pas un terminal.
function startNotice(stderr, text) {
  if (!stderr.isTTY) return () => {};
  stderr.write(text);
  return () => stderr.write("\r\u001b[2K");
}

export function auditErrorMessage(error, texts) {
  const code = error instanceof AuditError ? error.code : "INTERNAL_ERROR";
  return texts.audit[code] ?? texts.audit.INTERNAL_ERROR;
}

function writeFile(file, content, texts) {
  try {
    fs.writeFileSync(file, content);
    return null;
  } catch (error) {
    return texts.writeFailed(file, error.code ?? error.message);
  }
}

export function checkUsage(options, stdout, texts) {
  const both = options.failOn.filter((id) => options.ignore.includes(id));
  if (both.length > 0) return texts.failOnIgnored(both);
  if (options.format === "html" && !options.output && stdout.isTTY) return texts.htmlOnTty;
  return null;
}

// Écrit le rapport et le badge. Rend les messages d'erreur d'écriture.
async function deliver(report, options, { stdout, say, env, texts, m }) {
  const content = await renderReport(report, options.format, {
    ...options,
    color: wantsColor(options, stdout, env),
    width: stdout.columns,
  });
  const failures = [];
  if (options.output) {
    const failure = writeFile(options.output, content, texts);
    if (failure) failures.push(failure);
    else say(m.writtenTo(options.output));
  } else {
    stdout.write(content);
  }
  if (options.badge) {
    const failure = writeFile(options.badge, renderBadge(report, options), texts);
    if (failure) failures.push(failure);
    else say(m.badgeWrittenTo(options.badge));
  }
  return failures;
}

/**
 * @param {string[]} argv arguments, sans node ni le nom du script
 * @param {{ stdout?: object, stderr?: object, env?: object, audit?: Function }} [io]
 * @returns {Promise<number>} le code de sortie
 */
export async function run(argv, io = {}) {
  const { stdout = process.stdout, stderr = process.stderr, env = process.env, audit = defaultAudit } = io;
  const say = (text) => stderr.write(`${cleanTerminalText(text)}\n`);

  const parsed = parseArgs(argv, RULE_IDS);
  if (!parsed.ok) {
    say(parsed.error);
    return EXIT.USAGE;
  }
  const { options } = parsed;
  const { usage, errors: texts, report: m } = getCliMessages(options.lang);
  if (options.help || options.version) {
    stdout.write(`${options.help ? usage : readVersion()}\n`);
    return EXIT.OK;
  }
  const misuse = checkUsage(options, stdout, texts);
  if (misuse) {
    say(misuse);
    return EXIT.USAGE;
  }

  const stopNotice = startNotice(stderr, m.checking(cleanTerminalText(options.url)));
  let report;
  try {
    report = await audit(options.url, options);
  } catch (error) {
    stopNotice();
    say(auditErrorMessage(error, texts));
    return error?.code === "INVALID_URL" ? EXIT.USAGE : EXIT.FAILED;
  }
  stopNotice();

  const failures = await deliver(report, options, { stdout, say, env, texts, m });
  const verdict = judge(report, options);
  for (const text of [...failures, ...verdict.notes, ...verdict.errors]) say(text);
  return failures.length > 0 ? EXIT.FAILED : verdict.code;
}
