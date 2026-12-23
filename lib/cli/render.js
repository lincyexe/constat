// Picks the format of the report and decides whether the requested thresholds are met.

import { getCliMessages } from "./messages.js";
import { renderMarkdown } from "./markdown.js";
import { renderPrompt } from "./prompt.js";
import { renderText } from "./text.js";

export async function renderReport(report, format, options) {
  if (format === "json") return `${JSON.stringify(report, null, 2)}\n`;
  if (format === "markdown") return renderMarkdown(report, options);
  if (format === "prompt") return renderPrompt(report, options);
  if (format === "html") {
    // Only loaded on demand: it reads the fonts and styles from disk.
    const { renderHtml } = await import("../html-report.js");
    return renderHtml(report, { lang: options.lang, author: options.author });
  }
  return renderText(report, options);
}

/**
 * @returns {{ code: 0 | 1 | 3, errors: string[], notes: string[] }}
 */
export function judge(report, { minScore = null, failOn = [], lang = "en" }) {
  const { errors: texts } = getCliMessages(lang);
  const errors = [];
  let code = 0;

  const listed = report.findings.filter((finding) => failOn.includes(finding.id));
  const blocking = listed.filter(({ status }) => status === "problem").map(({ id }) => id);
  const unverified = listed.filter(({ status }) => status === "unknown").map(({ id }) => id);

  if (blocking.length > 0) {
    code = 1;
    errors.push(texts.failOnTriggered(blocking));
  }
  if (minScore !== null && report.score !== null && report.score < minScore) {
    code = 1;
    errors.push(texts.minScoreFailed(report.score, minScore));
  }
  // No score: the threshold can't be judged, and staying silent would look like a success.
  if (minScore !== null && report.score === null) {
    code = 3;
    errors.push(texts.nullScoreWithMinScore(minScore));
  }
  return { code, errors, notes: unverified.length > 0 ? [texts.failOnUnverified(unverified)] : [] };
}
