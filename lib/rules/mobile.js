import {
  KB,
  MB,
  formatBytes,
  formatInt,
  formatResourceEvidence,
  hasHtml,
  isJsRendered,
  jsRenderedResult,
  sanitizeEvidence,
} from "./helpers.js";

export const PAGE_WEIGHT_OK_MAX = 1.5 * MB;
export const PAGE_WEIGHT_IMPROVE_MAX = 4 * MB;
export const HEAVY_IMAGE_MIN = 500 * KB;
export const VERY_HEAVY_IMAGE_MIN = 1 * MB;
const SMALL_PAGE_MAX = 2 * KB;
export const RESPONSE_OK_MAX = 800;
export const RESPONSE_IMPROVE_MAX = 1800;

const viewportRule = {
  id: "viewport",
  category: "mobile",
  weight: 3,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier l'adaptation mobile de la page.",
      };
    }
    const raw = typeof facts.html.viewport === "string" ? facts.html.viewport.trim() : "";
    if (!raw) {
      return {
        status: "problem",
        detail: "Aucune balise viewport (adaptation mobile) n'a été trouvée.",
      };
    }

    const hasDeviceWidth = /width\s*=\s*device-width/i.test(raw);
    const blocksZoom =
      /user-scalable\s*=\s*(no|0)/i.test(raw) ||
      /maximum-scale\s*=\s*(0(\.\d+)?|1(\.0+)?)(?=$|[\s,;])/i.test(raw);

    if (!hasDeviceWidth) {
      return {
        status: "improve",
        detail: "La balise viewport est présente mais n'adapte pas la largeur à l'écran du téléphone.",
        evidence: sanitizeEvidence([raw]),
      };
    }
    if (blocksZoom) {
      return {
        status: "improve",
        detail: "La balise viewport est présente mais empêche le visiteur de zoomer sur téléphone.",
        evidence: sanitizeEvidence([raw]),
      };
    }
    return {
      status: "ok",
      detail: "Une balise viewport (adaptation mobile) valide a été trouvée.",
    };
  },
};

const pageWeightRule = {
  id: "page-weight",
  category: "mobile",
  weight: 2,
  evaluate(facts) {
    const resources = facts?.resources;
    if (!hasHtml(facts) || !resources || typeof resources.totalBytes !== "number") {
      return {
        status: "unknown",
        detail: "Impossible de mesurer le poids total de la page d'accueil.",
      };
    }
    if (typeof resources.found === "number" && resources.found > 0 && resources.measured === 0) {
      return {
        status: "unknown",
        detail: `Aucune des ${resources.found} ressources de la page n'a pu être mesurée.`,
      };
    }

    const htmlBytes = typeof facts.html.bytes === "number" ? facts.html.bytes : 0;
    const totalBytes = htmlBytes + resources.totalBytes;

    const scope =
      typeof resources.found === "number" && resources.found > 0
        ? `, sur ${resources.measured} ressources mesurées sur ${resources.found}`
        : "";

    const heaviest = Array.isArray(resources.items)
      ? [...resources.items]
          .filter((item) => item && typeof item.bytes === "number" && item.bytes > 0)
          .sort((a, b) => b.bytes - a.bytes)
          .slice(0, 5)
          .map(formatResourceEvidence)
      : [];

    // Un total partiel est un minimum : il peut prouver qu'une page est lourde, pas qu'elle est légère.
    const mostlyMeasured = !(resources.found > 0) || resources.measured >= resources.found / 2;
    if (totalBytes <= PAGE_WEIGHT_OK_MAX && !mostlyMeasured) {
      return {
        status: "unknown",
        detail: `Au moins ${formatBytes(totalBytes)}, mais trop peu de fichiers ont pu être pesés (${resources.measured} sur ${resources.found}) pour conclure.`,
      };
    }
    if (totalBytes <= PAGE_WEIGHT_OK_MAX) {
      return {
        status: "ok",
        detail: `Poids total mesuré\u00a0: ${formatBytes(totalBytes)} (conseillé\u00a0: 1,5 Mo au maximum)${scope}.`,
      };
    }
    if (totalBytes <= PAGE_WEIGHT_IMPROVE_MAX) {
      return {
        status: "improve",
        detail: `Poids total mesuré\u00a0: ${formatBytes(totalBytes)} (conseillé\u00a0: 1,5 Mo au maximum)${scope}.`,
        evidence: sanitizeEvidence(heaviest),
      };
    }
    return {
      status: "problem",
      detail: `Poids total mesuré\u00a0: ${formatBytes(totalBytes)} (au-delà de 4 Mo, le chargement devient très lourd)${scope}.`,
      evidence: sanitizeEvidence(heaviest),
    };
  },
};

const heavyImagesRule = {
  id: "heavy-images",
  category: "mobile",
  weight: 2,
  evaluate(facts) {
    const items = facts?.resources?.items;
    if (!Array.isArray(items)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier le poids des images de la page.",
      };
    }

    const images = items.filter((item) => item && item.type === "image");
    if (images.length === 0) {
      if (isJsRendered(facts)) {
        return jsRenderedResult();
      }
      if (facts?.html?.images?.total > 0) {
        return {
          status: "unknown",
          detail: "Les images présentes sur la page n'ont pas pu être mesurées.",
        };
      }
      return {
        status: "ok",
        detail: "Aucune image sur cette page.",
      };
    }

    const measured = images.filter((item) => typeof item.bytes === "number");
    if (measured.length === 0) {
      return {
        status: "unknown",
        detail: `Impossible de mesurer le poids des ${images.length} images trouvées.`,
      };
    }

    const sorted = [...measured].sort((a, b) => b.bytes - a.bytes);
    const maxBytes = sorted[0].bytes;
    const veryHeavy = sorted.filter((item) => item.bytes >= VERY_HEAVY_IMAGE_MIN);
    const heavy = sorted.filter(
      (item) => item.bytes >= HEAVY_IMAGE_MIN && item.bytes < VERY_HEAVY_IMAGE_MIN,
    );
    const measuredLabel = measured.length > 1 ? `${measured.length} images mesurées` : "1 image mesurée";

    if (veryHeavy.length > 0) {
      const s = veryHeavy.length > 1 ? "s" : "";
      const nt = veryHeavy.length > 1 ? "nt" : "";
      return {
        status: "problem",
        detail: `${veryHeavy.length} image${s} dépasse${nt} 1 Mo (la plus lourde pèse ${formatBytes(maxBytes)}) sur ${measuredLabel}.`,
        evidence: sanitizeEvidence(veryHeavy.slice(0, 5).map(formatResourceEvidence)),
      };
    }

    if (heavy.length > 0) {
      const s = heavy.length > 1 ? "s" : "";
      const nt = heavy.length > 1 ? "nt" : "";
      return {
        status: "improve",
        detail: `${heavy.length} image${s} pèse${nt} entre 500 Ko et 1 Mo (la plus lourde pèse ${formatBytes(maxBytes)}) sur ${measuredLabel}.`,
        evidence: sanitizeEvidence(heavy.slice(0, 5).map(formatResourceEvidence)),
      };
    }

    return {
      status: "ok",
      detail: `Aucune image trop lourde sur ${measuredLabel} (la plus lourde pèse ${formatBytes(maxBytes)}).`,
    };
  },
};

const responseTimeRule = {
  id: "response-time",
  category: "mobile",
  weight: 2,
  evaluate(facts) {
    const ms = facts?.responseMs;
    if (typeof ms !== "number" || Number.isNaN(ms)) {
      return {
        status: "unknown",
        detail: "Le temps de réponse du serveur n'a pas pu être mesuré.",
      };
    }
    if (ms <= RESPONSE_OK_MAX) {
      return {
        status: "ok",
        detail: `Temps de réponse mesuré\u00a0: ${formatInt(ms)} ms (conseillé\u00a0: 800 ms au maximum).`,
      };
    }
    if (ms <= RESPONSE_IMPROVE_MAX) {
      return {
        status: "improve",
        detail: `Temps de réponse mesuré\u00a0: ${formatInt(ms)} ms (conseillé\u00a0: 800 ms au maximum).`,
      };
    }
    return {
      status: "problem",
      detail: `Temps de réponse mesuré\u00a0: ${formatInt(ms)} ms (au-delà de 1\u00a0800 ms, l'attente devient sensible).`,
    };
  },
};

const compressionRule = {
  id: "compression",
  category: "mobile",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.compression;
    if (value === null || value === undefined) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier si le serveur compresse la page.",
      };
    }
    if (value === true) {
      return {
        status: "ok",
        detail: "La compression du serveur (gzip ou Brotli) est active.",
      };
    }
    if (facts?.html?.bytes < SMALL_PAGE_MAX) {
      return {
        status: "ok",
        detail: "La page est si légère que la compression n'apporterait rien.",
      };
    }
    return {
      status: "improve",
      detail: "La page est envoyée sans compression (gzip ou Brotli).",
    };
  },
};

const imageDimensionsRule = {
  id: "image-dimensions",
  category: "mobile",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return {
        status: "unknown",
        detail: "Impossible de vérifier les dimensions des images.",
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
    if (typeof images.withoutDimensions !== "number") {
      return {
        status: "unknown",
        detail: "Impossible de vérifier si les images indiquent leurs dimensions.",
      };
    }
    if (images.withoutDimensions === 0) {
      return {
        status: "ok",
        detail: images.total === 1
          ? "L'unique image de la page indique ses dimensions."
          : `Toutes les ${images.total} images indiquent leurs dimensions.`,
      };
    }
    const missing = images.withoutDimensions;
    const s = missing > 1 ? "s" : "";
    const nt = missing > 1 ? "nt" : "";
    return {
      status: "improve",
      detail: `${missing} image${s} sur ${images.total} n'indique${nt} pas ${missing > 1 ? "leurs" : "ses"} dimensions (largeur et hauteur).`,
    };
  },
};

export const mobileRules = [
  viewportRule,
  pageWeightRule,
  heavyImagesRule,
  responseTimeRule,
  compressionRule,
  imageDimensionsRule,
];
