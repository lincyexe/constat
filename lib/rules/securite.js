import { getProtocol, hasHtml, sanitizeEvidence } from "./helpers.js";

const httpsRule = {
  id: "https",
  category: "securite",
  weight: 3,
  evaluate(facts) {
    const protocol = getProtocol(facts?.finalUrl);
    if (!protocol) {
      return {
        status: "unknown",
        detail: "L'adresse finale du site n'a pas pu être déterminée.",
      };
    }
    if (protocol === "https:") {
      return {
        status: "ok",
        detail: "La page s'affiche bien en HTTPS (connexion chiffrée).",
      };
    }
    return {
      status: "problem",
      detail: "La page s'affiche en HTTP, sans chiffrement (pas de cadenas de sécurité).",
    };
  },
};

const httpsRedirectRule = {
  id: "https-redirect",
  category: "securite",
  weight: 2,
  evaluate(facts) {
    const redirects = facts?.httpRedirectsToHttps;
    if (redirects === null || redirects === undefined) {
      return {
        status: "unknown",
        detail: "Nous n'avons pas pu vérifier si l'adresse en http:// redirige vers https://.",
      };
    }
    if (redirects === true) {
      return {
        status: "ok",
        detail: "Une visite sur http:// redirige automatiquement vers https://.",
      };
    }
    return {
      status: "problem",
      detail: "L'adresse en http:// ne redirige pas automatiquement vers https://.",
    };
  },
};

const mixedContentRule = {
  id: "mixed-content",
  category: "securite",
  weight: 2,
  evaluate(facts) {
    const protocol = getProtocol(facts?.finalUrl);
    if (!protocol) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier le contenu mixte sans connaître l'adresse finale.",
      };
    }
    if (protocol !== "https:") {
      return {
        status: "unknown",
        detail: "La page n'est pas en HTTPS\u00a0: la vérification du contenu mixte ne s'applique pas encore.",
      };
    }
    if (!hasHtml(facts) || facts.html.mixedContent === null || facts.html.mixedContent === undefined) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier si la page charge des fichiers non sécurisés.",
      };
    }

    const raw = facts.html.mixedContent;
    let count = 0;
    let evidence = [];

    if (Array.isArray(raw)) {
      count = raw.length;
      evidence = sanitizeEvidence(raw);
    } else if (typeof raw === "number" && !Number.isNaN(raw)) {
      count = raw;
    } else if (typeof raw === "boolean") {
      count = raw ? 1 : 0;
    } else {
      return {
        status: "unknown",
        detail: "Impossible d'interpréter la mesure du contenu mixte.",
      };
    }

    if (count === 0) {
      return {
        status: "ok",
        detail: "Aucune ressource chargée en HTTP non sécurisé n'a été trouvée.",
      };
    }

    const pluriel = count > 1 ? "s" : "";
    return {
      status: "problem",
      detail: `${count} ressource${pluriel} chargée${pluriel} en HTTP non sécurisé sur une page HTTPS.`,
      evidence,
    };
  },
};

const hstsRule = {
  id: "hsts",
  category: "securite",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.hsts;
    if (value === null || value === undefined) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier si l'en-tête de sécurité HSTS est activé.",
      };
    }
    if (value === true) {
      return {
        status: "ok",
        detail: "L'en-tête de sécurité HSTS est bien activé.",
      };
    }
    return {
      status: "improve",
      detail: "L'en-tête de sécurité HSTS n'a pas été détecté.",
    };
  },
};

const nosniffRule = {
  id: "nosniff",
  category: "securite",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.nosniff;
    if (value === null || value === undefined) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier la présence de l'en-tête X-Content-Type-Options.",
      };
    }
    if (value === true) {
      return {
        status: "ok",
        detail: "L'en-tête de sécurité X-Content-Type-Options (nosniff) est bien présent.",
      };
    }
    return {
      status: "improve",
      detail: "L'en-tête de sécurité X-Content-Type-Options (nosniff) n'a pas été détecté.",
    };
  },
};

const frameProtectionRule = {
  id: "frame-protection",
  category: "securite",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.frameProtection;
    if (value === null || value === undefined) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier si le site bloque son affichage dans un cadre externe.",
      };
    }
    if (value === true) {
      return {
        status: "ok",
        detail: "La protection contre l'affichage dans un autre site est bien active.",
      };
    }
    return {
      status: "improve",
      detail: "Aucune protection contre l'affichage dans un cadre externe n'a été détectée.",
    };
  },
};

export const securiteRules = [
  httpsRule,
  httpsRedirectRule,
  mixedContentRule,
  hstsRule,
  nosniffRule,
  frameProtectionRule,
];
