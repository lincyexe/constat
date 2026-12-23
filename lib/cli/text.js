// A report to read in a terminal: 80 columns, optional color.
// Color never carries meaning on its own: each status also has a sign and a word.

import { getCliMessages } from "./messages.js";
import { cleanTerminalText } from "./sanitize.js";

const MIN_WIDTH = 40;
const MAX_WIDTH = 96;
const GAUGE_SIZE = 20;
const MARKS = { problem: "✗", improve: "~", ok: "✓", unknown: "?" };
const MARK_STYLES = { problem: "red", improve: "yellow", ok: "green", unknown: "dim" };
const CODES = {
  bold: "1",
  dim: "2",
  red: "31",
  green: "32",
  yellow: "33",
  blue: "34",
  tag: "1;30;43",
};

function createPainter(color) {
  return (style, text) => (color ? `\u001b[${CODES[style]}m${text}\u001b[0m` : text);
}

function visibleLength(text) {
  return [...text].length;
}

// Splits a word longer than the line (an address, for example).
function splitLongWord(word, width) {
  const letters = [...word];
  const parts = [];
  while (letters.length > 0) parts.push(letters.splice(0, width).join(""));
  return parts;
}

export function wrapText(text, width) {
  const words = cleanTerminalText(text)
    .split(" ")
    .flatMap((word) => (visibleLength(word) > width ? splitLongWord(word, width) : word));
  const lines = [];
  let line = "";
  for (const word of words) {
    if (line && visibleLength(line) + 1 + visibleLength(word) > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// An indented paragraph, with an optional label on its first line.
function paragraph(text, { width, indent, label = "", paint, style }) {
  const pad = " ".repeat(indent);
  const lines = wrapText(label ? `${label} ${text}` : text, width - indent);
  return lines.map((line, index) => {
    if (style) return `${pad}${paint(style, line)}`;
    if (index === 0 && label && line.startsWith(label)) {
      return `${pad}${paint("bold", label)}${line.slice(label.length)}`;
    }
    return `${pad}${line}`;
  });
}

function heading(text, context) {
  const lines = wrapText(text, context.width - 2);
  return ["", ...lines.map((line) => `  ${context.paint("bold", line)}`), ""];
}

function renderHeader(report, context) {
  const { m, paint, width } = context;
  const score = report.score === null ? m.scoreUnknown : `${report.score}/100`;
  const lines = [
    "",
    `  ${paint("bold", "Constat")}  ${paint("blue", cleanTerminalText(report.host))}`,
    "",
    `  ${paint("tag", ` ${score} `)}`,
    "",
    ...paragraph(report.verdict, { width, indent: 2, paint }),
  ];
  if (report.capped) {
    const text = m.cappedAt(report.capped.max, report.capped.reason);
    lines.push(...paragraph(text, { width, indent: 2, label: `${m.scoreLabel}`, paint }));
  }
  if (report.facts?.jsRendered) {
    lines.push(...paragraph(m.jsRenderedNotice, { width, indent: 2, paint, style: "yellow" }));
  }
  if (report.facts?.truncated) {
    lines.push(...paragraph(m.truncatedNotice, { width, indent: 2, paint, style: "yellow" }));
  }
  return lines;
}

function renderCategories(report, { paint, width }) {
  const longest = Math.max(...report.categories.map(({ label }) => visibleLength(label)));
  const size = Math.max(5, Math.min(GAUGE_SIZE, width - longest - 9));
  return ["", ...report.categories.map(({ label, score }) => {
    const filled = Math.round(((score ?? 0) / 100) * size);
    const gauge = paint("blue", "━".repeat(filled)) + paint("dim", "─".repeat(size - filled));
    const value = score === null ? "–" : String(score);
    return `  ${label.padEnd(longest)}  ${gauge}  ${value.padStart(3)}`;
  })];
}

function renderFullFinding(finding, number, context) {
  const { m, paint, width, verbose } = context;
  const options = { width, indent: 6, paint };
  const [first, ...rest] = wrapText(finding.title, width - 6);
  const lines = [
    `  ${paint("tag", String(number).padStart(2))}  ${paint("bold", first)}`,
    ...rest.map((line) => `      ${paint("bold", line)}`),
    ...paragraph(finding.detail, options),
  ];
  if (verbose) {
    for (const text of finding.evidence) lines.push(...paragraph(`· ${text}`, { ...options, style: "dim" }));
    lines.push(...paragraph(finding.why, { ...options, label: `${m.whyLabel}:` }));
  }
  lines.push(...paragraph(finding.fix, { ...options, label: `${m.fixLabel}:` }));
  const practical = `${finding.id} · ${m.effort[finding.effort]} · ${m.who[finding.who]}`;
  lines.push(...paragraph(practical, { ...options, style: "dim" }), "");
  return lines;
}

function renderShortFinding(finding, { paint, width }) {
  const mark = paint(MARK_STYLES[finding.status], MARKS[finding.status]);
  const lines = wrapText(finding.title, width - 6);
  const last = lines.length - 1;
  const idFits = visibleLength(lines[last]) + finding.id.length + 8 <= width;
  return lines.map((line, index) => {
    const id = index === last && idFits ? `  ${paint("dim", finding.id)}` : "";
    return `  ${index === 0 ? mark : " "}   ${line}${id}`;
  });
}

// "✗ 5 to fix   ~ 7 to improve...", on several lines if the window is narrow.
function renderLegend(counts, { m, paint, width }) {
  const lines = [""];
  let used = width;
  for (const status of Object.keys(MARKS).filter((name) => counts[name] > 0)) {
    const text = ` ${counts[status]} ${m.legend[status]}`;
    const item = paint(MARK_STYLES[status], MARKS[status]) + text;
    const size = visibleLength(text) + 1;
    if (used + 3 + size > width) {
      lines.push(`  ${item}`);
      used = 2 + size;
    } else {
      lines[lines.length - 1] += `   ${item}`;
      used += 3 + size;
    }
  }
  return lines;
}

function renderVerbose(report, context) {
  const { m } = context;
  const lines = [];
  for (const [status, title] of [["ok", m.okHeading], ["unknown", m.unknownHeading]]) {
    const findings = report.findings.filter((finding) => finding.status === status);
    if (findings.length === 0) continue;
    lines.push(...heading(title, context), ...findings.flatMap((f) => renderShortFinding(f, context)));
  }
  return lines;
}

/**
 * @param {object} report from buildReport
 * @param {{ lang?: string, verbose?: boolean, color?: boolean, width?: number }} [options]
 * @returns {string}
 */
export function renderText(report, options = {}) {
  const context = {
    m: getCliMessages(options.lang).report,
    paint: createPainter(Boolean(options.color)),
    width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, options.width || 80)) - 2,
    verbose: Boolean(options.verbose),
  };
  const toFix = report.findings.filter(({ status }) => status === "problem" || status === "improve");
  const detailed = context.verbose ? toFix : toFix.slice(0, 3);
  const others = toFix.slice(detailed.length);

  const lines = [
    ...renderHeader(report, context),
    ...renderLegend(report.counts, context),
    ...renderCategories(report, context),
  ];
  if (toFix.length === 0) {
    lines.push("", ...paragraph(context.m.allGood, { width: context.width, indent: 2 }));
  } else {
    const title = context.verbose ? context.m.toFixHeading : context.m.fixFirstShort(detailed.length);
    lines.push(...heading(title, context));
    lines.push(...detailed.flatMap((finding, index) => renderFullFinding(finding, index + 1, context)));
    lines.pop();
  }
  if (others.length > 0) {
    lines.push(...heading(context.m.otherHeading, context));
    lines.push(...others.flatMap((finding) => renderShortFinding(finding, context)));
  }
  lines.push(...(context.verbose
    ? renderVerbose(report, context)
    : ["", ...paragraph(context.m.moreHint, { width: context.width, indent: 2, paint: context.paint, style: "dim" })]));
  return `${lines.join("\n")}\n\n`;
}
