import { clipText, hasHtml, isJsRendered, jsRenderedResult, sanitizeEvidence } from "./helpers.js";

function hasLink(link) {
  return Boolean(link && typeof link === "object" && (link.href || link.text));
}

function linkEvidence(link) {
  const label = link.text ? clipText(link.text, 120) : "";
  const href = link.href ? clipText(link.href, 160) : "";
  if (label && href) {
    return sanitizeEvidence([`${label} (${href})`]);
  }
  return sanitizeEvidence([label || href]);
}

// Si la page est trop longue pour être lue en entier, le pied de page a pu nous échapper.
function truncatedResult(what) {
  return {
    status: "unknown",
    detail: `La page est trop longue pour être lue en entier\u00a0: nous n'avons pas trouvé ${what} dans la partie analysée.`,
  };
}

const legalRule = {
  id: "legal",
  category: "confiance",
  weight: 3,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier la présence d'un lien vers les mentions légales.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (hasLink(facts.html.legalLink)) {
      return {
        status: "ok",
        detail: "Un lien vers les mentions légales a été trouvé sur la page d'accueil.",
        evidence: linkEvidence(facts.html.legalLink),
      };
    }
    if (facts.html.truncated === true) {
      return truncatedResult("de lien vers les mentions légales");
    }
    return {
      status: "problem",
      detail: "Nous n'avons pas trouvé de lien vers les mentions légales sur la page d'accueil.",
    };
  },
};

const contactRule = {
  id: "contact",
  category: "confiance",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier vos moyens de contact sur la page d'accueil.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }

    const { contactLink, phone, email, form } = facts.html;
    const allUnknown =
      contactLink === undefined &&
      (phone === null || phone === undefined) &&
      (email === null || email === undefined) &&
      (form === null || form === undefined);

    if (allUnknown) {
      return {
        status: "unknown",
        detail: "Les informations de contact n'ont pas pu être vérifiées.",
      };
    }

    const found = [];
    if (phone === true) found.push("un numéro de téléphone");
    if (email === true) found.push("une adresse e-mail");
    if (form === true) found.push("un formulaire de contact");
    if (hasLink(contactLink)) found.push("un lien de contact");

    if (found.length === 0 && facts.html.truncated === true) {
      return truncatedResult("de moyen de contact");
    }
    if (found.length === 0) {
      return {
        status: "problem",
        detail: "Nous n'avons trouvé ni téléphone, ni e-mail, ni formulaire, ni lien de contact sur la page d'accueil.",
      };
    }

    const summary =
      found.length === 1
        ? found[0]
        : `${found.slice(0, -1).join(", ")} et ${found[found.length - 1]}`;

    return {
      status: "ok",
      detail: `Trouvé sur la page d'accueil\u00a0: ${summary}.`,
      evidence: hasLink(contactLink) ? linkEvidence(contactLink) : [],
    };
  },
};

const privacyRule = {
  id: "privacy",
  category: "confiance",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier la présence d'un lien vers la politique de confidentialité.",
      };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (hasLink(facts.html.privacyLink)) {
      return {
        status: "ok",
        detail: "Un lien vers la politique de confidentialité a été trouvé sur la page d'accueil.",
        evidence: linkEvidence(facts.html.privacyLink),
      };
    }
    if (facts.html.truncated === true) {
      return truncatedResult("de lien vers une politique de confidentialité");
    }
    return {
      status: "problem",
      detail: "Nous n'avons pas trouvé de lien vers une politique de confidentialité sur la page d'accueil.",
    };
  },
};

const trackersRule = {
  id: "trackers",
  category: "confiance",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts) || !Array.isArray(facts.html.trackers)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier la présence d'outils de suivi dans le code de la page.",
      };
    }

    const trackers = [
      ...new Set(
        facts.html.trackers
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean),
      ),
    ];
    const consentTool =
      typeof facts.html.consentTool === "string" && facts.html.consentTool.trim()
        ? facts.html.consentTool.trim()
        : null;

    if (trackers.length === 0) {
      return {
        status: "ok",
        detail: "Aucun outil de suivi ou publicitaire connu n'a été détecté dans le code de la page.",
      };
    }

    const s = trackers.length > 1 ? "s" : "";
    if (consentTool) {
      return {
        status: "ok",
        detail: `${trackers.length} outil${s} de suivi détecté${s}, avec un outil de consentement identifié (${clipText(consentTool, 80)}).`,
        evidence: sanitizeEvidence(trackers),
      };
    }

    // Jamais "problem" : on ne voit pas ce qui se passe après le clic du visiteur.
    return {
      status: "improve",
      detail: `${trackers.length} outil${s} de suivi détecté${s} dans le code sans outil de consentement identifié.`,
      evidence: sanitizeEvidence(trackers),
    };
  },
};

const faviconRule = {
  id: "favicon",
  category: "confiance",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier l'icône d'onglet (favicon) du site.",
      };
    }
    const value = facts.html.favicon;
    const hasFavicon =
      typeof value === "string" ? value.trim().length > 0 : Boolean(value);

    if (hasFavicon) {
      return {
        status: "ok",
        detail: "Une icône de site (favicon) a été trouvée.",
      };
    }
    return {
      status: "improve",
      detail: "Aucune icône de site (favicon) n'a été déclarée sur la page d'accueil.",
    };
  },
};

export const confianceRules = [
  legalRule,
  contactRule,
  privacyRule,
  trackersRule,
  faviconRule,
];
