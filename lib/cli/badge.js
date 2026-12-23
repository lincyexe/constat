// A "constat | 92/100" badge for a README, drawn without any external service.

import { getCliMessages } from "./messages.js";

const LABEL = "constat";
const LABEL_WIDTH = 54;

// Backgrounds dark enough to keep white text readable.
function badgeColor(score) {
  if (score === null) return "#5f6670";
  if (score >= 80) return "#2b7a3d";
  if (score >= 50) return "#8a5a00";
  return "#b3261e";
}

function label(x, width, text) {
  return `<text x="${x + width / 2}" y="14" textLength="${width - 12}">${text}</text>`;
}

/**
 * @param {{ score: number | null }} report
 * @param {{ lang?: string }} [options]
 * @returns {string}
 */
export function renderBadge(report, options = {}) {
  const value = report.score === null ? getCliMessages(options.lang).badge.notAvailable : `${report.score}/100`;
  const valueWidth = Math.round(value.length * 6.6) + 12;
  const width = LABEL_WIDTH + valueWidth;
  const name = `${LABEL}: ${value}`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${name}">`,
    `<title>${name}</title>`,
    `<clipPath id="r"><rect width="${width}" height="20" rx="3"/></clipPath>`,
    `<g clip-path="url(#r)"><rect width="${LABEL_WIDTH}" height="20" fill="#3b424d"/>`,
    `<rect x="${LABEL_WIDTH}" width="${valueWidth}" height="20" fill="${badgeColor(report.score)}"/></g>`,
    `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">`,
    label(0, LABEL_WIDTH, LABEL),
    label(LABEL_WIDTH, valueWidth, value),
    "</g></svg>",
    "",
  ].join("\n");
}
