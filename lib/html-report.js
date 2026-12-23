// Rapport HTML autonome : une seule page, polices et styles compris, sans aucune requête réseau.
// Le contenu est dessiné par les vues du site ; ici, on ne fait qu'emballer.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { el, renderWith, texts } from "../web/js/dom.js";
import { reportView } from "../web/js/rapport.js";
import { nodeDocument } from "./html-report/document.js";

export const SITE_URL = "https://constat-web.pages.dev";
export const REPOSITORY_URL = "https://github.com/lincyexe/constat";
const WEB = new URL("../web/", import.meta.url);

// Les traits de stylo que les vues réutilisent avec <use>. Les mêmes que dans web/index.html.
export const STROKES = {
  coche: '<symbol id="trait-coche" viewBox="0 0 24 24"><path d="M3.5 12.8c2.3 1.9 4 4.1 5.5 7C11.6 13 15.4 7.3 21.5 2.7"/></symbol>',
  croix: '<symbol id="trait-croix" viewBox="0 0 24 24"><path d="M4 3.5c4.7 5 9.8 10.6 15.8 17M20.5 3.2C14.7 8.6 9 14.5 3.6 20.8"/></symbol>',
  barre: '<symbol id="trait-barre" viewBox="0 0 24 24"><path d="M19.5 3C14.3 8.7 9.3 14.6 4.8 21"/></symbol>',
  question: '<symbol id="trait-question" viewBox="0 0 24 24"><path d="M7 7.5C7.4 1.5 17.6 1.7 17 7.9c-.3 3.5-5 4.2-5 8.1M12 20.6l.1.3"/></symbol>',
  cercle: '<symbol id="trait-cercle" viewBox="0 0 200 120" preserveAspectRatio="none"><path pathLength="1" d="M132 9C82-2 12 14 7 58c-4 40 58 56 104 53 50-3 86-26 82-58C189 20 138 5 74 13"/></symbol>',
};

// Facultatif : à l'impression, les points repliés s'ouvrent, puis reprennent leur état.
const PRINT_SCRIPT = `let closed = [];
addEventListener('beforeprint', () => {
  closed = [...document.querySelectorAll('details:not([open])')];
  for (const details of closed) details.open = true;
});
addEventListener('afterprint', () => { for (const details of closed) details.open = false; });`;

function readWeb(path) {
  return readFileSync(new URL(path, WEB), "utf8");
}

function embedFonts(css) {
  return css.replace(/url\('\/(css\/fonts\/[\w-]+\.woff2)'\)/g, (_match, path) => {
    const font = readFileSync(new URL(path, WEB)).toString("base64");
    return `url('data:font/woff2;base64,${font}')`;
  });
}

function buildStyles(lang) {
  const print = readWeb("css/impression.css") + (lang === "en" ? readWeb("css/impression-en.css") : "");
  return `${embedFonts(readWeb("css/base.css"))}\n${readWeb("css/rapport.css")}\n@media print {\n${print}\n}`;
}

function sha256(text) {
  return `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
}

function policy(styles) {
  return [
    "default-src 'none'",
    `style-src ${sha256(styles)}`,
    `script-src ${sha256(PRINT_SCRIPT)}`,
    "font-src data:",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

function footer() {
  return el("footer", { class: "pied" },
    el("nav", {}, el("a", { href: REPOSITORY_URL }, `${texts().standalone.madeWith}Constat`)));
}

/**
 * @param {object} report rapport de buildReport
 * @param {{ lang?: "en" | "fr", author?: string | null }} [options]
 * @returns {string} une page HTML complète
 */
export function renderHtml(report, options = {}) {
  const lang = options.lang ?? report.lang ?? "en";
  const styles = buildStyles(lang);
  const logo = readWeb("favicon.svg").replace("<svg ", '<svg width="28" height="28" aria-hidden="true" ');

  return renderWith(nodeDocument, lang, () => {
    const title = el("title", {}, texts().standalone.pageTitle(report.host));
    const view = reportView(report, { siteUrl: SITE_URL, author: options.author ?? "" });
    return `<!doctype html>
<html lang="${lang === "fr" ? "fr" : "en"}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy(styles)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
${title}
<style>${styles}</style>
</head>
<body>
<svg class="reserve" aria-hidden="true" width="0" height="0">${Object.values(STROKES).join("")}</svg>
<header class="entete"><span class="marque">${logo}Constat</span></header>
<main>${view}</main>
${footer()}
<script>${PRINT_SCRIPT}</script>
</body>
</html>
`;
  });
}
