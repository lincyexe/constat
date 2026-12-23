// Builds the sample HTML reports in docs/: node scripts/make-html-example.mjs
import { writeFileSync } from "node:fs";
import { renderHtml } from "../lib/html-report.js";
import { generateExampleReport } from "./make-example.mjs";

for (const [lang, name] of [["en", "example-report.html"], ["fr", "example-report.fr.html"]]) {
  const file = new URL(`../docs/${name}`, import.meta.url);
  writeFileSync(file, renderHtml(generateExampleReport(lang), { lang }));
  console.log(file.pathname);
}
