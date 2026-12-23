// Analyse et validation des arguments de la ligne de commande et des listes de règles.

import { getCliMessages } from "./messages.js";

export const SUPPORTED_LANGS = new Set(["en", "fr"]);
export const SUPPORTED_FORMATS = new Set(["text", "json", "markdown", "prompt", "html"]);

const VALUE_OPTIONS = new Set([
  "--lang",
  "--format",
  "--output",
  "--min-score",
  "--fail-on",
  "--ignore",
  "--author",
  "--badge",
]);

/**
 * Pré-détecte `--lang` dans argv afin d'afficher l'aide et les erreurs d'arguments
 * dans la langue choisie par l'utilisateur.
 * @param {string[]} argv
 * @returns {"en" | "fr"}
 */
function sniffLang(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") break;
    if (arg === "--lang" && i + 1 < argv.length) {
      const val = String(argv[i + 1]).trim().toLowerCase();
      if (SUPPORTED_LANGS.has(val)) return val;
    } else if (arg.startsWith("--lang=")) {
      const val = arg.slice("--lang=".length).trim().toLowerCase();
      if (SUPPORTED_LANGS.has(val)) return val;
    }
  }
  return "en";
}

/**
 * Valide une note minimale entière entre 0 et 100.
 * @param {string} raw
 * @param {string} [lang]
 */
export function parseMinScore(raw, lang = "en") {
  const m = getCliMessages(lang);
  const trimmed = String(raw ?? "").trim();
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: m.errors.invalidMinScore(raw) };
  }
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    return { ok: false, error: m.errors.invalidMinScore(raw) };
  }
  return { ok: true, value };
}

/**
 * Découpe et valide une liste d'identifiants de règles séparés par des virgules.
 * @param {string} raw
 * @param {Iterable<string>} validRuleIds
 * @param {string} flagName
 * @param {string} [lang]
 */
export function parseRuleList(raw, validRuleIds, flagName, lang = "en") {
  const m = getCliMessages(lang);
  const validList = [...validRuleIds];
  const validSet = new Set(validList);
  const ids = String(raw ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (ids.length === 0) {
    return { ok: false, error: m.errors.emptyRuleList(flagName) };
  }

  const unknown = ids.filter((id) => !validSet.has(id));
  if (unknown.length > 0) {
    return { ok: false, error: m.errors.unknownRules(flagName, unknown, validList) };
  }

  return { ok: true, ids };
}

function splitOptionToken(token) {
  const eq = token.indexOf("=");
  if (eq === -1) return { name: token, inlineValue: null };
  return { name: token.slice(0, eq), inlineValue: token.slice(eq + 1) };
}

/**
 * Analyse argv (sans node ni script) et retourne un objet structuré ou une erreur claire.
 * @param {string[]} argv
 * @param {Iterable<string>} validRuleIds
 */
export function parseArgs(argv, validRuleIds) {
  const initialLang = sniffLang(argv);
  const options = {
    url: null,
    lang: "en",
    format: "text",
    output: null,
    badge: null,
    author: null,
    minScore: null,
    failOn: [],
    ignore: [],
    allowLocal: false,
    verbose: false,
    noColor: false,
    help: false,
    version: false,
  };

  let afterDoubleDash = false;

  for (let i = 0; i < argv.length; i++) {
    const raw = String(argv[i]);
    const m = getCliMessages(options.lang || initialLang);

    if (!afterDoubleDash && raw === "--") {
      afterDoubleDash = true;
      continue;
    }

    if (!afterDoubleDash && raw.startsWith("-") && raw !== "-") {
      const { name, inlineValue } = splitOptionToken(raw);

      if (name === "--help" || name === "-h") {
        options.help = true;
        continue;
      }
      if (name === "--version" || name === "-v") {
        options.version = true;
        continue;
      }
      if (name === "--allow-local") {
        options.allowLocal = true;
        continue;
      }
      if (name === "--verbose") {
        options.verbose = true;
        continue;
      }
      if (name === "--no-color") {
        options.noColor = true;
        continue;
      }

      if (!VALUE_OPTIONS.has(name)) {
        return { ok: false, lang: initialLang, error: m.errors.unknownOption(name) };
      }

      let value = inlineValue;
      if (value === null) {
        if (i + 1 >= argv.length) {
          return { ok: false, lang: initialLang, error: m.errors.missingValue(name) };
        }
        i += 1;
        value = String(argv[i]);
      }

      if (name === "--lang") {
        const clean = value.trim().toLowerCase();
        if (!SUPPORTED_LANGS.has(clean)) {
          return { ok: false, lang: initialLang, error: m.errors.invalidLang(value) };
        }
        options.lang = clean;
      } else if (name === "--format") {
        const clean = value.trim().toLowerCase();
        if (!SUPPORTED_FORMATS.has(clean)) {
          return { ok: false, lang: initialLang, error: m.errors.invalidFormat(value) };
        }
        options.format = clean;
      } else if (name === "--output") {
        if (!value.trim()) {
          return { ok: false, lang: initialLang, error: m.errors.missingValue(name) };
        }
        options.output = value;
      } else if (name === "--badge") {
        if (!value.trim()) {
          return { ok: false, lang: initialLang, error: m.errors.missingValue(name) };
        }
        options.badge = value;
      } else if (name === "--author") {
        if (!value.trim()) {
          return { ok: false, lang: initialLang, error: m.errors.missingValue(name) };
        }
        options.author = value;
      } else if (name === "--min-score") {
        const parsed = parseMinScore(value, initialLang);
        if (!parsed.ok) return { ok: false, lang: initialLang, error: parsed.error };
        options.minScore = parsed.value;
      } else if (name === "--fail-on") {
        const parsed = parseRuleList(value, validRuleIds, "--fail-on", initialLang);
        if (!parsed.ok) return { ok: false, lang: initialLang, error: parsed.error };
        options.failOn.push(...parsed.ids);
      } else if (name === "--ignore") {
        const parsed = parseRuleList(value, validRuleIds, "--ignore", initialLang);
        if (!parsed.ok) return { ok: false, lang: initialLang, error: parsed.error };
        options.ignore.push(...parsed.ids);
      }
      continue;
    }

    if (options.url === null) {
      options.url = raw;
    } else {
      return { ok: false, lang: initialLang, error: m.errors.extraUrl(raw) };
    }
  }

  // Déduplique --fail-on et --ignore en conservant l'ordre.
  options.failOn = [...new Set(options.failOn)];
  options.ignore = [...new Set(options.ignore)];

  if (!options.help && !options.version && !options.url) {
    const m = getCliMessages(options.lang);
    return { ok: false, lang: options.lang, error: m.errors.missingUrl };
  }

  return { ok: true, options };
}
