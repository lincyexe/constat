// Choisit la mise en forme du rapport et décide si les seuils demandés sont respectés.

import { getCliMessages } from "./messages.js";
import { renderMarkdown } from "./markdown.js";
import { renderPrompt } from "./prompt.js";
import { renderText } from "./text.js";

export async function renderReport(report, format, options) {
  if (format === "json") return `${JSON.stringify(report, null, 2)}\n`;
  if (format === "markdown") return renderMarkdown(report, options);
  if (format === "prompt") return renderPrompt(report, options);
  if (format === "html") {
    // Chargé seulement si demandé : les polices et les styles sont lus sur le disque.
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
  // Pas de note : le seuil ne peut pas être jugé, et le silence passerait pour un succès.
  if (minScore !== null && report.score === null) {
    code = 3;
    errors.push(texts.nullScoreWithMinScore(minScore));
  }
  return { code, errors, notes: unverified.length > 0 ? [texts.failOnUnverified(unverified)] : [] };
}
