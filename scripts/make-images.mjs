// Prépare les pages qui servent à photographier Constat pour le README et le partage :
//   node scripts/make-images.mjs <dossier>
// Les captures elles-mêmes se font ensuite avec un navigateur.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderText } from "../lib/cli/text.js";
import { escapeHtml } from "../lib/html-report/document.js";
import { generateExampleReport } from "./make-example.mjs";

const COLORS = { 1: "b", 2: "d", 31: "r", 32: "g", 33: "y", 34: "l", "1;30;43": "t" };

// Codes de couleur du terminal → balises. Un seul niveau : renderText n'imbrique jamais les couleurs.
function ansiToHtml(line) {
  return line.split("\u001b[").map((part, index) => {
    if (index === 0) return escapeHtml(part);
    const [, code, text] = part.match(/^([\d;]*)m([^]*)$/);
    return COLORS[code] ? `<span class="${COLORS[code]}">${escapeHtml(text)}</span>` : escapeHtml(text);
  }).join("");
}

const folder = path.resolve(process.argv[2] ?? ".");
mkdirSync(folder, { recursive: true });
const text = renderText(generateExampleReport("en"), { lang: "en", color: true, width: 84 });
const lines = text.trimEnd().split("\n").map(ansiToHtml);
writeFileSync(path.join(folder, "terminal.json"), JSON.stringify(lines));
console.log(`${lines.length} lignes`);
