// Rapport en Markdown : résumé d'un job GitHub ou commentaire de pull request.

import { getCliMessages } from "./messages.js";
import { escapeMarkdown } from "./sanitize.js";

const ICONS = { problem: "❌", improve: "⚠️", ok: "✅", unknown: "❔" };

// Nos conseils contiennent du code entre accents graves : il est gardé tel quel, le reste est échappé.
function adviceMarkdown(text) {
  return text.split("`").map((part, index) => (index % 2 === 0 ? escapeText(part) : `\`${part}\``)).join("");
}

// escapeMarkdown retire les espaces du bord ; ici ils séparent la phrase du code.
function escapeText(part) {
  const [, before, body, after] = part.match(/^(\s*)([^]*?)(\s*)$/);
  return before + escapeMarkdown(body) + after;
}

function categoryTable(report, m) {
  const rows = report.categories.map(({ label, score, counts }) =>
    `| ${escapeMarkdown(label)} | ${score ?? "–"} | ${counts.problem} | ${counts.improve} | ${counts.ok} | ${counts.unknown} |`);
  return [`| ${m.mdTableHeaders.join(" | ")} |`, "|---|--:|--:|--:|--:|--:|", ...rows];
}

function findingBlock(finding, m) {
  const summary = m.mdFixSummary(m.effort[finding.effort], m.who[finding.who]);
  const evidence = finding.evidence.map((text) => `- ${escapeMarkdown(text)}`);
  return [
    `### ${ICONS[finding.status]} ${escapeMarkdown(finding.title)}`,
    "",
    `${escapeMarkdown(finding.detail)} \`${finding.id}\``,
    "",
    `<details><summary>${summary}</summary>`,
    "",
    ...(evidence.length > 0 ? [`**${m.evidenceLabel}**`, "", ...evidence, ""] : []),
    `**${m.whyLabel}** ${escapeMarkdown(finding.why)}`,
    "",
    `**${m.fixLabel}** ${adviceMarkdown(finding.fix)}`,
    "",
    "</details>",
    "",
  ];
}

function shortList(findings, m, counts) {
  if (findings.length === 0) return [];
  return [
    `<details><summary>${m.mdPassingSummary(counts.ok, counts.unknown)}</summary>`,
    "",
    ...findings.map((finding) => `- ${ICONS[finding.status]} ${escapeMarkdown(finding.title)} \`${finding.id}\``),
    "",
    "</details>",
    "",
  ];
}

/**
 * @param {object} report rapport de buildReport
 * @param {{ lang?: string }} [options]
 * @returns {string}
 */
export function renderMarkdown(report, options = {}) {
  const m = getCliMessages(options.lang).report;
  const toFix = report.findings.filter(({ status }) => status === "problem" || status === "improve");
  const others = report.findings.filter(({ status }) => status === "ok" || status === "unknown");
  const score = report.score === null ? m.scoreUnknown : `${report.score}/100`;

  const lines = [
    `## Constat · ${escapeMarkdown(report.host)} · ${score}`,
    "",
    escapeMarkdown(report.verdict),
    "",
    ...(report.capped ? [escapeMarkdown(`${m.scoreLabel} ${m.cappedAt(report.capped.max, report.capped.reason)}`), ""] : []),
    ...(report.facts?.jsRendered ? [`> ${m.jsRenderedNotice}`, ""] : []),
    ...(report.facts?.truncated ? [`> ${m.truncatedNotice}`, ""] : []),
    ...categoryTable(report, m),
    "",
    ...(toFix.length === 0 ? [m.allGood, ""] : toFix.flatMap((finding) => findingBlock(finding, m))),
    ...shortList(others, m, report.counts),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}
