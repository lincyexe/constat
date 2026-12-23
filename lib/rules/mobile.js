import {
  KB,
  MB,
  MAX_EVIDENCE_ITEMS,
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

function resourceEvidenceItem(item) {
  return {
    key: "resourceSize",
    params: { url: item.url || "", bytes: item.bytes },
  };
}

const viewportRule = {
  id: "viewport",
  category: "mobile",
  weight: 3,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "viewport.unknown" } };
    }
    const raw = typeof facts.html.viewport === "string" ? facts.html.viewport.trim() : "";
    if (!raw) {
      return { status: "problem", detail: { key: "viewport.missing" } };
    }

    const hasDeviceWidth = /width\s*=\s*device-width/i.test(raw);
    const blocksZoom =
      /user-scalable\s*=\s*(no|0)/i.test(raw) ||
      /maximum-scale\s*=\s*(0(\.\d+)?|1(\.0+)?)(?=$|[\s,;])/i.test(raw);

    if (!hasDeviceWidth) {
      return {
        status: "improve",
        detail: { key: "viewport.noDeviceWidth" },
        evidence: sanitizeEvidence([raw]),
      };
    }
    if (blocksZoom) {
      return {
        status: "improve",
        detail: { key: "viewport.blocksZoom" },
        evidence: sanitizeEvidence([raw]),
      };
    }
    return { status: "ok", detail: { key: "viewport.ok" } };
  },
};

const pageWeightRule = {
  id: "page-weight",
  category: "mobile",
  weight: 2,
  evaluate(facts) {
    const resources = facts?.resources;
    if (!hasHtml(facts) || !resources || typeof resources.totalBytes !== "number") {
      return { status: "unknown", detail: { key: "pageWeight.unknown" } };
    }
    if (typeof resources.found === "number" && resources.found > 0 && resources.measured === 0) {
      return {
        status: "unknown",
        detail: { key: "pageWeight.noneMeasured", params: { found: resources.found } },
      };
    }

    const htmlBytes = typeof facts.html.bytes === "number" ? facts.html.bytes : 0;
    const totalBytes = htmlBytes + resources.totalBytes;
    const params = {
      totalBytes,
      measured: resources.measured,
      found: resources.found,
    };

    const heaviest = Array.isArray(resources.items)
      ? [...resources.items]
          .filter((item) => item && typeof item.bytes === "number" && item.bytes > 0)
          .sort((a, b) => b.bytes - a.bytes)
          .slice(0, MAX_EVIDENCE_ITEMS)
          .map(resourceEvidenceItem)
      : [];

    // Un total partiel est un minimum : il peut prouver qu'une page est lourde, pas qu'elle est légère.
    const mostlyMeasured = !(resources.found > 0) || resources.measured >= resources.found / 2;
    if (totalBytes <= PAGE_WEIGHT_OK_MAX && !mostlyMeasured) {
      return {
        status: "unknown",
        detail: { key: "pageWeight.tooFewMeasured", params },
      };
    }
    if (totalBytes <= PAGE_WEIGHT_OK_MAX) {
      return { status: "ok", detail: { key: "pageWeight.ok", params } };
    }
    if (totalBytes <= PAGE_WEIGHT_IMPROVE_MAX) {
      return {
        status: "improve",
        detail: { key: "pageWeight.improve", params },
        evidence: heaviest,
      };
    }
    return {
      status: "problem",
      detail: { key: "pageWeight.problem", params },
      evidence: heaviest,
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
      return { status: "unknown", detail: { key: "heavyImages.unknown" } };
    }

    const images = items.filter((item) => item && item.type === "image");
    if (images.length === 0) {
      if (isJsRendered(facts)) {
        return jsRenderedResult();
      }
      if (facts?.html?.images?.total > 0) {
        return { status: "unknown", detail: { key: "heavyImages.unmeasuredHtmlImages" } };
      }
      return { status: "ok", detail: { key: "heavyImages.noImages" } };
    }

    const measured = images.filter((item) => typeof item.bytes === "number");
    if (measured.length === 0) {
      return {
        status: "unknown",
        detail: { key: "heavyImages.noneMeasured", params: { count: images.length } },
      };
    }

    const sorted = [...measured].sort((a, b) => b.bytes - a.bytes);
    const maxBytes = sorted[0].bytes;
    const veryHeavy = sorted.filter((item) => item.bytes >= VERY_HEAVY_IMAGE_MIN);
    const heavy = sorted.filter(
      (item) => item.bytes >= HEAVY_IMAGE_MIN && item.bytes < VERY_HEAVY_IMAGE_MIN,
    );

    if (veryHeavy.length > 0) {
      return {
        status: "problem",
        detail: {
          key: "heavyImages.problem",
          params: { count: veryHeavy.length, maxBytes, measured: measured.length },
        },
        evidence: veryHeavy.slice(0, MAX_EVIDENCE_ITEMS).map(resourceEvidenceItem),
      };
    }

    if (heavy.length > 0) {
      return {
        status: "improve",
        detail: {
          key: "heavyImages.improve",
          params: { count: heavy.length, maxBytes, measured: measured.length },
        },
        evidence: heavy.slice(0, MAX_EVIDENCE_ITEMS).map(resourceEvidenceItem),
      };
    }

    return {
      status: "ok",
      detail: {
        key: "heavyImages.ok",
        params: { maxBytes, measured: measured.length },
      },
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
      return { status: "unknown", detail: { key: "responseTime.unknown" } };
    }
    if (ms <= RESPONSE_OK_MAX) {
      return { status: "ok", detail: { key: "responseTime.ok", params: { ms } } };
    }
    if (ms <= RESPONSE_IMPROVE_MAX) {
      return { status: "improve", detail: { key: "responseTime.improve", params: { ms } } };
    }
    return { status: "problem", detail: { key: "responseTime.problem", params: { ms } } };
  },
};

const compressionRule = {
  id: "compression",
  category: "mobile",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.compression;
    if (value === null || value === undefined) {
      return { status: "unknown", detail: { key: "compression.unknown" } };
    }
    if (value === true) {
      return { status: "ok", detail: { key: "compression.ok" } };
    }
    if (facts?.html?.bytes < SMALL_PAGE_MAX) {
      return { status: "ok", detail: { key: "compression.smallPage" } };
    }
    return { status: "improve", detail: { key: "compression.improve" } };
  },
};

const imageDimensionsRule = {
  id: "image-dimensions",
  category: "mobile",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "imageDimensions.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    const images = facts.html.images;
    if (!images || typeof images.total !== "number") {
      return { status: "unknown", detail: { key: "imageDimensions.unknownCount" } };
    }
    if (images.total === 0) {
      return { status: "ok", detail: { key: "imageDimensions.noImages" } };
    }
    if (typeof images.withoutDimensions !== "number") {
      return { status: "unknown", detail: { key: "imageDimensions.unknownMissing" } };
    }
    if (images.withoutDimensions === 0) {
      return {
        status: "ok",
        detail: { key: "imageDimensions.ok", params: { total: images.total } },
      };
    }
    return {
      status: "improve",
      detail: {
        key: "imageDimensions.improve",
        params: { missing: images.withoutDimensions, total: images.total },
      },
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
