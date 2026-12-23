// A brief to paste into a coding agent. Whatever comes from the website stays data:
// it is locked in a block that its own content can't close.

import { getCliMessages } from "./messages.js";
import { buildSafeFence, cleanTerminalText, shellQuote } from "./sanitize.js";

export const COMMAND = "npx github:lincyexe/constat";

function baseCommand(report, { allowLocal, ignore = [] }) {
  const parts = [COMMAND, shellQuote(report.url)];
  if (allowLocal) parts.push("--allow-local");
  if (ignore.length > 0) parts.push("--ignore", ignore.join(","));
  return parts.join(" ");
}

function dataBlock(finding) {
  const body = [finding.detail, ...finding.evidence].map(cleanTerminalText).join("\n");
  const fence = buildSafeFence(body);
  return [`${fence}site-data`, body, fence];
}

function step(finding, index, command, m) {
  const lines = [
    `## ${index + 1}. ${finding.title} (\`${finding.id}\`)`,
    "",
    m.dataLabel,
    "",
    ...dataBlock(finding),
    "",
    `**${m.whyLabel}:** ${finding.why}`,
    "",
    `**${m.fixLabel}:** ${finding.fix}`,
    "",
  ];
  if (finding.status === "problem") {
    lines.push(`**${m.verifyLabel}:** \`${command} --fail-on ${finding.id}\``, "");
  }
  return lines;
}

/**
 * @param {object} report from buildReport
 * @param {{ lang?: string, allowLocal?: boolean, ignore?: string[] }} [options]
 * @returns {string}
 */
export function renderPrompt(report, options = {}) {
  const m = getCliMessages(options.lang).prompt;
  const command = baseCommand(report, options);
  const toFix = report.findings.filter(({ status }) => status === "problem" || status === "improve");
  const lines = [m.title(cleanTerminalText(report.host)), "", m.scoreLine(report.score), ""];

  if (toFix.length === 0) return `${[...lines, m.noFixes].join("\n")}\n`;

  lines.push(m.intro, "", m.untrustedWarning, "", ...m.rules.map((rule) => `- ${rule}`), "");
  lines.push(...toFix.flatMap((finding, index) => step(finding, index, command, m)));
  lines.push(`## ${m.finalTitle}`, "", m.finalCheck, "", "```bash", `${command} --format prompt`, "```");
  return `${lines.join("\n")}\n`;
}
