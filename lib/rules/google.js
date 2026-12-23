import { clipText, hasHtml, isJsRendered, jsRenderedResult, sanitizeEvidence } from "./helpers.js";
import { extractGoogleRobotsDirectives } from "../page-helpers.js";

export const TITLE_MIN = 15;
export const TITLE_MAX = 65;
export const DESCRIPTION_MIN = 70;
export const DESCRIPTION_MAX = 170;

const indexableRule = {
  id: "indexable",
  category: "google",
  weight: 3,
  evaluate(facts) {
    const robotsBlocks = facts?.robotsBlocksAll;
    const rawRobotsMeta = typeof facts?.html?.robotsMeta === "string" ? facts.html.robotsMeta : "";
    const robotsMeta = extractGoogleRobotsDirectives(rawRobotsMeta);
    const metaNoindex = /\bnoindex\b/i.test(robotsMeta);

    if (robotsBlocks === true && metaNoindex) {
      return {
        status: "problem",
        detail: "Le fichier robots.txt et la balise meta robots (noindex) empêchent Google d'afficher ce site.",
      };
    }
    if (robotsBlocks === true) {
      return {
        status: "problem",
        detail: "Le fichier robots.txt interdit à Google d'explorer votre site.",
      };
    }
    if (metaNoindex) {
      return {
        status: "problem",
        detail: "Une balise «\u00a0noindex\u00a0» sur la page d'accueil demande à Google de ne pas la référencer.",
        evidence: sanitizeEvidence([robotsMeta]),
      };
    }

    if (!hasHtml(facts) || robotsBlocks === null || robotsBlocks === undefined) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier complètement si Google est autorisé à afficher votre site.",
      };
    }

    return {
      status: "ok",
      detail: "Aucun blocage d'indexation (noindex ou robots.txt) n'a été détecté.",
    };
  },
};

const titleRule = {
  id: "title",
  category: "google",
  weight: 3,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier le titre de la page d'accueil.",
      };
    }
    const title = typeof facts.html.title === "string" ? facts.html.title.trim() : "";
    const count = facts.html.titleCount;

    if (!title || count === 0) {
      return {
        status: "problem",
        detail: "Aucun titre (balise title) n'a été trouvé sur la page d'accueil.",
      };
    }
    if (typeof count === "number" && count > 1) {
      return {
        status: "improve",
        detail: `${count} balises titre ont été trouvées sur la page d'accueil (il n'en faut qu'une seule).`,
        evidence: sanitizeEvidence([title]),
      };
    }
    if (title.length < TITLE_MIN) {
      const s = title.length > 1 ? "s" : "";
      return {
        status: "improve",
        detail: `Le titre compte ${title.length} caractère${s}, c'est trop court (conseillé\u00a0: entre 15 et 65 caractères).`,
        evidence: sanitizeEvidence([title]),
      };
    }
    if (title.length > TITLE_MAX) {
      return {
        status: "improve",
        detail: `Le titre compte ${title.length} caractères, c'est trop long (conseillé\u00a0: entre 15 et 65 caractères).`,
        evidence: sanitizeEvidence([title]),
      };
    }
    return {
      status: "ok",
      detail: `Le titre compte ${title.length} caractères (conseillé\u00a0: entre 15 et 65 caractères).`,
      evidence: sanitizeEvidence([title]),
    };
  },
};

const descriptionRule = {
  id: "description",
  category: "google",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier le résumé pour Google (meta description).",
      };
    }
    const description =
      typeof facts.html.description === "string" ? facts.html.description.trim() : "";

    if (!description) {
      return {
        status: "problem",
        detail: "Aucune balise de description (meta description) n'a été trouvée sur la page d'accueil.",
      };
    }
    if (description.length < DESCRIPTION_MIN) {
      const s = description.length > 1 ? "s" : "";
      return {
        status: "improve",
        detail: `La description compte ${description.length} caractère${s}, c'est trop court (conseillé\u00a0: entre 70 et 170 caractères).`,
        evidence: sanitizeEvidence([description]),
      };
    }
    if (description.length > DESCRIPTION_MAX) {
      return {
        status: "improve",
        detail: `La description compte ${description.length} caractères, c'est trop long (conseillé\u00a0: entre 70 et 170 caractères).`,
        evidence: sanitizeEvidence([description]),
      };
    }
    return {
      status: "ok",
      detail: `La description compte ${description.length} caractères (conseillé\u00a0: entre 70 et 170 caractères).`,
      evidence: sanitizeEvidence([description]),
    };
  },
};

const h1Rule = {
  id: "h1",
  category: "google",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier le titre principal de la page.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (!Array.isArray(facts.html.h1)) {
      return {
        status: "unknown",
        detail: "Impossible de compter les titres principaux (balises H1) de la page.",
      };
    }

    const headings = facts.html.h1
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean)
      .map((text) => clipText(text, 120));

    if (headings.length === 0) {
      return {
        status: "problem",
        detail: "Aucun titre principal (balise H1) n'a été trouvé sur la page d'accueil.",
      };
    }
    if (headings.length > 1) {
      return {
        status: "improve",
        detail: `${headings.length} titres principaux (balises H1) ont été trouvés\u00a0; un seul est conseillé.`,
        evidence: sanitizeEvidence(headings),
      };
    }
    return {
      status: "ok",
      detail: "1 titre principal (balise H1) a été trouvé sur la page d'accueil.",
      evidence: sanitizeEvidence(headings),
    };
  },
};

const socialPreviewRule = {
  id: "social-preview",
  category: "google",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts) || !facts.html.og || typeof facts.html.og !== "object") {
      return {
        status: "unknown",
        detail: "Impossible de vérifier les informations d'aperçu de partage (Open Graph).",
      };
    }

    const { title, description, image } = facts.html.og;
    const missing = [];
    if (typeof title !== "string" || !title.trim()) missing.push("le titre");
    if (typeof description !== "string" || !description.trim()) missing.push("la description");
    if (typeof image !== "string" || !image.trim()) missing.push("l'image");

    if (missing.length === 0) {
      return {
        status: "ok",
        detail: "Titre, description et image de partage (Open Graph) sont tous présents.",
      };
    }
    if (missing.length === 3) {
      return {
        status: "improve",
        detail: "Aucune information de partage (Open Graph) n'a été trouvée sur la page.",
      };
    }
    return {
      status: "improve",
      detail: `Aperçu de partage (Open Graph) incomplet\u00a0: il manque ${missing.join(" et ")}.`,
    };
  },
};

const sitemapRule = {
  id: "sitemap",
  category: "google",
  weight: 1,
  evaluate(facts) {
    const value = facts?.sitemap;
    if (value === null || value === undefined) {
      return {
        status: "unknown",
        detail: "La vérification du fichier sitemap (plan du site) n'a pas pu aboutir.",
      };
    }
    if (value === true) {
      return {
        status: "ok",
        detail: "Un plan du site (sitemap.xml) a été trouvé.",
      };
    }
    return {
      status: "improve",
      detail: "Aucun plan du site (sitemap.xml) n'a été trouvé.",
    };
  },
};

export const googleRules = [
  indexableRule,
  titleRule,
  descriptionRule,
  h1Rule,
  socialPreviewRule,
  sitemapRule,
];
