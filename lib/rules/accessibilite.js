import { clipText, hasHtml, isJsRendered, jsRenderedResult, sanitizeEvidence } from "./helpers.js";

const VALID_LANG_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;

const langRule = {
  id: "lang",
  category: "accessibilite",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier la langue déclarée sur la page.",
      };
    }
    const lang = typeof facts.html.lang === "string" ? facts.html.lang.trim() : "";
    if (!lang) {
      return {
        status: "problem",
        detail: "Aucune langue n'est déclarée dans le code de la page (attribut lang).",
      };
    }
    if (!VALID_LANG_PATTERN.test(lang)) {
      return {
        status: "improve",
        detail: `Le code de langue «\u00a0${clipText(lang, 40)}\u00a0» ne suit pas le format standard (par exemple «\u00a0fr\u00a0»).`,
      };
    }
    return {
      status: "ok",
      detail: `Langue déclarée\u00a0: «\u00a0${clipText(lang, 40)}\u00a0».`,
    };
  },
};

const imageAltRule = {
  id: "image-alt",
  category: "accessibilite",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier les textes descriptifs des images.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    const images = facts.html.images;
    if (!images || typeof images.total !== "number") {
      return {
        status: "unknown",
        detail: "Impossible de compter les images de la page.",
      };
    }
    if (images.total === 0) {
      return {
        status: "ok",
        detail: "Aucune image sur cette page.",
      };
    }
    if (typeof images.missingAlt !== "number") {
      return {
        status: "unknown",
        detail: "Impossible de vérifier les textes alternatifs des images.",
      };
    }

    const missing = images.missingAlt;
    if (missing === 0) {
      return {
        status: "ok",
        detail: images.total === 1
          ? "L'unique image de la page a bien un texte alternatif (attribut alt)."
          : `Toutes les ${images.total} images ont un texte alternatif (attribut alt).`,
      };
    }

    const s = missing > 1 ? "s" : "";
    const verb = missing > 1 ? "n'ont" : "n'a";
    const detail = `${missing} image${s} sur ${images.total} ${verb} pas de texte alternatif (attribut alt).`;

    if (missing >= 3 || missing / images.total >= 0.5) {
      return { status: "problem", detail };
    }
    return { status: "improve", detail };
  },
};

const headingsRule = {
  id: "headings",
  category: "accessibilite",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier la structure des titres de la page.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (!Array.isArray(facts.html.headingLevels)) {
      return {
        status: "unknown",
        detail: "Impossible de lire les niveaux de titres de la page.",
      };
    }

    const levels = facts.html.headingLevels.filter(
      (level) => Number.isInteger(level) && level >= 1 && level <= 6,
    );
    if (levels.length === 0) {
      return {
        status: "problem",
        detail: "Aucun titre (niveaux H1 à H6) n'a été trouvé pour structurer la page.",
      };
    }

    const skips = [];
    for (let i = 1; i < levels.length; i += 1) {
      if (levels[i] > levels[i - 1] + 1) {
        skips.push(`H${levels[i - 1]} vers H${levels[i]}`);
      }
    }

    if (skips.length === 0) {
      const min = Math.min(...levels);
      const max = Math.max(...levels);
      const s = levels.length > 1 ? "s" : "";
      const range = min === max ? `niveau ${min}` : `niveaux ${min} à ${max}`;
      return {
        status: "ok",
        detail: `${levels.length} titre${s} bien ordonné${s} (${range}) sans saut de niveau.`,
      };
    }

    const s = skips.length > 1 ? "s" : "";
    return {
      status: "improve",
      detail: `${skips.length} saut${s} de niveau détecté${s} dans les titres (par exemple ${skips[0]}).`,
      evidence: sanitizeEvidence(skips),
    };
  },
};

const linkNamesRule = {
  id: "link-names",
  category: "accessibilite",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier les noms des liens et boutons.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    const links = facts.html.links;
    const buttons = facts.html.buttons;
    if (!links && !buttons) {
      return {
        status: "unknown",
        detail: "Impossible de compter les liens et boutons de la page.",
      };
    }
    if (
      (links && (typeof links.total !== "number" || typeof links.withoutName !== "number")) ||
      (buttons && (typeof buttons.total !== "number" || typeof buttons.withoutName !== "number"))
    ) {
      return {
        status: "unknown",
        detail: "Les données sur les liens et boutons sont incomplètes.",
      };
    }

    const total = (links?.total ?? 0) + (buttons?.total ?? 0);
    const withoutName = (links?.withoutName ?? 0) + (buttons?.withoutName ?? 0);

    if (total === 0) {
      return {
        status: "ok",
        detail: "Aucun lien ni bouton sur cette page.",
      };
    }
    if (withoutName === 0) {
      return {
        status: "ok",
        detail: total === 1
          ? "L'unique lien ou bouton de la page a bien un nom lisible."
          : `Tous les ${total} liens et boutons ont un nom lisible.`,
      };
    }

    const s = withoutName > 1 ? "s" : "";
    const verb = withoutName > 1 ? "n'ont" : "n'a";
    const detail = `${withoutName} lien${s} ou bouton${s} sur ${total} ${verb} pas de nom lisible.`;

    if (withoutName >= 5 || withoutName / total >= 0.25) {
      return { status: "problem", detail };
    }
    return { status: "improve", detail };
  },
};

const fieldLabelsRule = {
  id: "field-labels",
  category: "accessibilite",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier les champs de formulaire.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    const fields = facts.html.fields;
    if (!fields || typeof fields.total !== "number") {
      return {
        status: "unknown",
        detail: "Impossible de compter les champs de formulaire de la page.",
      };
    }
    if (fields.total === 0) {
      return {
        status: "ok",
        detail: "Aucun champ de formulaire sur cette page.",
      };
    }
    if (typeof fields.withoutLabel !== "number") {
      return {
        status: "unknown",
        detail: "Impossible de vérifier les étiquettes des champs de formulaire.",
      };
    }

    const missing = fields.withoutLabel;
    if (missing === 0) {
      return {
        status: "ok",
        detail: fields.total === 1
          ? "L'unique champ de formulaire trouvé a une étiquette claire."
          : `Les ${fields.total} champs de formulaire trouvés ont tous une étiquette claire.`,
      };
    }

    const s = missing > 1 ? "s" : "";
    const verb = missing > 1 ? "n'ont" : "n'a";
    const detail = `${missing} champ${s} de formulaire sur ${fields.total} ${verb} pas d'étiquette associée.`;

    if (missing >= 3 || missing / fields.total >= 0.5) {
      return { status: "problem", detail };
    }
    return { status: "improve", detail };
  },
};

export const accessibiliteRules = [
  langRule,
  imageAltRule,
  headingsRule,
  linkNamesRule,
  fieldLabelsRule,
];
