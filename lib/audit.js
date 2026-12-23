// Analyse complète d'une page : mesurer, puis juger. Utilisée par la ligne de commande,
// l'action GitHub et les projets qui importent Constat.

import { collect } from "./collect.js";
import { checkUrl } from "./guard.js";
import { buildReport } from "./report.js";

/**
 * @param {string} url adresse, avec ou sans https://
 * @param {{ lang?: "en" | "fr", ignore?: string[], allowLocal?: boolean, fetch?: typeof fetch }} [options]
 * @returns {Promise<object>} le rapport décrit dans docs/CONTRACT.md, section 6
 */
export async function audit(url, options = {}) {
  const { lang = "en", ignore = [], allowLocal = false, fetch } = options;
  // Un site public n'a pas à faire lire l'ordinateur local : la permission ne sert
  // que si l'adresse demandée est elle-même locale.
  const startsLocal = allowLocal && !checkUrl(url).ok;
  const facts = await collect(url, { allowLocal: startsLocal, ...(fetch ? { fetch } : {}) });
  return buildReport(facts, { lang, ignore });
}
