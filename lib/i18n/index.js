// Point d'entrée des traductions du moteur (français et anglais).

import fr from "./fr.js";
import en from "./en.js";

const TEXTS = { fr, en };

export const SUPPORTED_LANGS = Object.keys(TEXTS);

export function getTexts(lang = "fr") {
  if (typeof lang !== "string" || !Object.hasOwn(TEXTS, lang)) {
    throw new Error(
      `Langue inconnue : "${lang}" (langues disponibles : ${SUPPORTED_LANGS.join(", ")}).`,
    );
  }
  return TEXTS[lang];
}

export function getAdvice(texts, ruleId, status) {
  const entry = texts.advice[ruleId];
  if (!entry) {
    throw new Error(`Conseil manquant pour la règle "${ruleId}"`);
  }
  const title = entry.titles[status];
  if (!title) {
    throw new Error(`Titre manquant pour la règle "${ruleId}" et le statut "${status}"`);
  }
  return {
    title,
    why: entry.why,
    fix: entry.fix,
    effort: entry.effort,
    who: entry.who,
  };
}

export function renderDetail(detail, langOrTexts = "fr") {
  if (typeof detail === "string") {
    return detail;
  }
  const texts = typeof langOrTexts === "string" ? getTexts(langOrTexts) : langOrTexts;
  if (!detail || typeof detail !== "object" || typeof detail.key !== "string") {
    throw new Error("Détail de règle invalide : clé attendue.");
  }
  const renderer = texts.details[detail.key];
  if (typeof renderer !== "function") {
    throw new Error(`Clé de détail inconnue : "${detail.key}".`);
  }
  return renderer(detail.params || {});
}

export function renderEvidence(evidence, langOrTexts = "fr") {
  if (!Array.isArray(evidence)) {
    return [];
  }
  const texts = typeof langOrTexts === "string" ? getTexts(langOrTexts) : langOrTexts;
  return evidence.map((item) =>
    item && typeof item === "object" && typeof item.key === "string"
      ? renderDetail(item, texts)
      : item,
  );
}
