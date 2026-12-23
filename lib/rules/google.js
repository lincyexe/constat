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
      return { status: "problem", detail: { key: "indexable.bothBlocked" } };
    }
    if (robotsBlocks === true) {
      return { status: "problem", detail: { key: "indexable.robotsBlocked" } };
    }
    if (metaNoindex) {
      return {
        status: "problem",
        detail: { key: "indexable.metaNoindex" },
        evidence: sanitizeEvidence([robotsMeta]),
      };
    }

    if (!hasHtml(facts) || robotsBlocks === null || robotsBlocks === undefined) {
      return { status: "unknown", detail: { key: "indexable.unknown" } };
    }

    return { status: "ok", detail: { key: "indexable.ok" } };
  },
};

const titleRule = {
  id: "title",
  category: "google",
  weight: 3,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "title.unknown" } };
    }
    const title = typeof facts.html.title === "string" ? facts.html.title.trim() : "";
    const count = facts.html.titleCount;

    if (!title || count === 0) {
      return { status: "problem", detail: { key: "title.missing" } };
    }
    if (typeof count === "number" && count > 1) {
      return {
        status: "improve",
        detail: { key: "title.multiple", params: { count } },
        evidence: sanitizeEvidence([title]),
      };
    }
    if (title.length < TITLE_MIN) {
      return {
        status: "improve",
        detail: { key: "title.tooShort", params: { length: title.length } },
        evidence: sanitizeEvidence([title]),
      };
    }
    if (title.length > TITLE_MAX) {
      return {
        status: "improve",
        detail: { key: "title.tooLong", params: { length: title.length } },
        evidence: sanitizeEvidence([title]),
      };
    }
    return {
      status: "ok",
      detail: { key: "title.ok", params: { length: title.length } },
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
      return { status: "unknown", detail: { key: "description.unknown" } };
    }
    const description =
      typeof facts.html.description === "string" ? facts.html.description.trim() : "";

    if (!description) {
      return { status: "problem", detail: { key: "description.missing" } };
    }
    if (description.length < DESCRIPTION_MIN) {
      return {
        status: "improve",
        detail: { key: "description.tooShort", params: { length: description.length } },
        evidence: sanitizeEvidence([description]),
      };
    }
    if (description.length > DESCRIPTION_MAX) {
      return {
        status: "improve",
        detail: { key: "description.tooLong", params: { length: description.length } },
        evidence: sanitizeEvidence([description]),
      };
    }
    return {
      status: "ok",
      detail: { key: "description.ok", params: { length: description.length } },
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
      return { status: "unknown", detail: { key: "h1.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (!Array.isArray(facts.html.h1)) {
      return { status: "unknown", detail: { key: "h1.unknownCount" } };
    }

    const headings = facts.html.h1
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean)
      .map((text) => clipText(text, 120));

    if (headings.length === 0) {
      return { status: "problem", detail: { key: "h1.missing" } };
    }
    if (headings.length > 1) {
      return {
        status: "improve",
        detail: { key: "h1.multiple", params: { count: headings.length } },
        evidence: sanitizeEvidence(headings),
      };
    }
    return {
      status: "ok",
      detail: { key: "h1.ok" },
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
      return { status: "unknown", detail: { key: "socialPreview.unknown" } };
    }

    const { title, description, image } = facts.html.og;
    const missing = [];
    if (typeof title !== "string" || !title.trim()) missing.push("title");
    if (typeof description !== "string" || !description.trim()) missing.push("description");
    if (typeof image !== "string" || !image.trim()) missing.push("image");

    if (missing.length === 0) {
      return { status: "ok", detail: { key: "socialPreview.ok" } };
    }
    if (missing.length === 3) {
      return { status: "improve", detail: { key: "socialPreview.none" } };
    }
    return {
      status: "improve",
      detail: { key: "socialPreview.incomplete", params: { missing } },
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
      return { status: "unknown", detail: { key: "sitemap.unknown" } };
    }
    if (value === true) {
      return { status: "ok", detail: { key: "sitemap.ok" } };
    }
    return { status: "improve", detail: { key: "sitemap.improve" } };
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
