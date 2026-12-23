import {
  MAX_EVIDENCE_ITEMS,
  clipText,
  hasHtml,
  isJsRendered,
  jsRenderedResult,
} from "./helpers.js";

const VALID_LANG_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;

const langRule = {
  id: "lang",
  category: "accessibilite",
  weight: 1,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "lang.unknown" } };
    }
    const lang = typeof facts.html.lang === "string" ? facts.html.lang.trim() : "";
    if (!lang) {
      return { status: "problem", detail: { key: "lang.missing" } };
    }
    if (!VALID_LANG_PATTERN.test(lang)) {
      return {
        status: "improve",
        detail: { key: "lang.invalid", params: { lang: clipText(lang, 40) } },
      };
    }
    return {
      status: "ok",
      detail: { key: "lang.ok", params: { lang: clipText(lang, 40) } },
    };
  },
};

const imageAltRule = {
  id: "image-alt",
  category: "accessibilite",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "imageAlt.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    const images = facts.html.images;
    if (!images || typeof images.total !== "number") {
      return { status: "unknown", detail: { key: "imageAlt.unknownCount" } };
    }
    if (images.total === 0) {
      return { status: "ok", detail: { key: "imageAlt.noImages" } };
    }
    if (typeof images.missingAlt !== "number") {
      return { status: "unknown", detail: { key: "imageAlt.unknownMissing" } };
    }

    const missing = images.missingAlt;
    if (missing === 0) {
      return {
        status: "ok",
        detail: { key: "imageAlt.ok", params: { total: images.total } },
      };
    }

    const detail = { key: "imageAlt.missing", params: { missing, total: images.total } };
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
      return { status: "unknown", detail: { key: "headings.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (!Array.isArray(facts.html.headingLevels)) {
      return { status: "unknown", detail: { key: "headings.unknownLevels" } };
    }

    const levels = facts.html.headingLevels.filter(
      (level) => Number.isInteger(level) && level >= 1 && level <= 6,
    );
    if (levels.length === 0) {
      return { status: "problem", detail: { key: "headings.missing" } };
    }

    const skips = [];
    for (let i = 1; i < levels.length; i += 1) {
      if (levels[i] > levels[i - 1] + 1) {
        skips.push({ from: levels[i - 1], to: levels[i] });
      }
    }

    if (skips.length === 0) {
      return {
        status: "ok",
        detail: {
          key: "headings.ok",
          params: {
            count: levels.length,
            min: Math.min(...levels),
            max: Math.max(...levels),
          },
        },
      };
    }

    return {
      status: "improve",
      detail: {
        key: "headings.skips",
        params: {
          count: skips.length,
          firstFrom: skips[0].from,
          firstTo: skips[0].to,
        },
      },
      evidence: skips.slice(0, MAX_EVIDENCE_ITEMS).map((skip) => ({
        key: "headingSkip",
        params: skip,
      })),
    };
  },
};

const linkNamesRule = {
  id: "link-names",
  category: "accessibilite",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "linkNames.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    const links = facts.html.links;
    const buttons = facts.html.buttons;
    if (!links && !buttons) {
      return { status: "unknown", detail: { key: "linkNames.unknownCount" } };
    }
    if (
      (links && (typeof links.total !== "number" || typeof links.withoutName !== "number")) ||
      (buttons && (typeof buttons.total !== "number" || typeof buttons.withoutName !== "number"))
    ) {
      return { status: "unknown", detail: { key: "linkNames.incomplete" } };
    }

    const total = (links?.total ?? 0) + (buttons?.total ?? 0);
    const withoutName = (links?.withoutName ?? 0) + (buttons?.withoutName ?? 0);

    if (total === 0) {
      return { status: "ok", detail: { key: "linkNames.none" } };
    }
    if (withoutName === 0) {
      return { status: "ok", detail: { key: "linkNames.ok", params: { total } } };
    }

    const detail = { key: "linkNames.missing", params: { missing: withoutName, total } };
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
      return { status: "unknown", detail: { key: "fieldLabels.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    const fields = facts.html.fields;
    if (!fields || typeof fields.total !== "number") {
      return { status: "unknown", detail: { key: "fieldLabels.unknownCount" } };
    }
    if (fields.total === 0) {
      return { status: "ok", detail: { key: "fieldLabels.none" } };
    }
    if (typeof fields.withoutLabel !== "number") {
      return { status: "unknown", detail: { key: "fieldLabels.unknownMissing" } };
    }

    const missing = fields.withoutLabel;
    if (missing === 0) {
      return { status: "ok", detail: { key: "fieldLabels.ok", params: { total: fields.total } } };
    }

    const detail = { key: "fieldLabels.missing", params: { missing, total: fields.total } };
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
