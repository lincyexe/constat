// The full analysis of a page: measure, then judge. Used by the command line,
// the GitHub Action and the projects that import Constat.

import { collect } from "./collect.js";
import { checkUrl } from "./guard.js";
import { buildReport } from "./report.js";

/**
 * @param {string} url address, with or without https://
 * @param {{ lang?: "en" | "fr", ignore?: string[], allowLocal?: boolean, fetch?: typeof fetch }} [options]
 * @returns {Promise<object>} the report described in docs/SPEC.md, section 6
 */
export async function audit(url, options = {}) {
  const { lang = "en", ignore = [], allowLocal = false, fetch } = options;
  // A public website has no business making us read the local machine: the permission
  // only applies when the requested address is itself local.
  const startsLocal = allowLocal && !checkUrl(url).ok;
  const facts = await collect(url, { allowLocal: startsLocal, ...(fetch ? { fetch } : {}) });
  return buildReport(facts, { lang, ignore });
}
