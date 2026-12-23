import { getProtocol, hasHtml, sanitizeEvidence } from "./helpers.js";

const httpsRule = {
  id: "https",
  category: "security",
  weight: 3,
  evaluate(facts) {
    const protocol = getProtocol(facts?.finalUrl);
    if (!protocol) {
      return { status: "unknown", detail: { key: "https.unknown" } };
    }
    if (protocol === "https:") {
      return { status: "ok", detail: { key: "https.ok" } };
    }
    return { status: "problem", detail: { key: "https.problem" } };
  },
};

const httpsRedirectRule = {
  id: "https-redirect",
  category: "security",
  weight: 2,
  evaluate(facts) {
    const redirects = facts?.httpRedirectsToHttps;
    if (redirects === null || redirects === undefined) {
      return { status: "unknown", detail: { key: "httpsRedirect.unknown" } };
    }
    if (redirects === true) {
      return { status: "ok", detail: { key: "httpsRedirect.ok" } };
    }
    return { status: "problem", detail: { key: "httpsRedirect.problem" } };
  },
};

const mixedContentRule = {
  id: "mixed-content",
  category: "security",
  weight: 2,
  evaluate(facts) {
    const protocol = getProtocol(facts?.finalUrl);
    if (!protocol) {
      return { status: "unknown", detail: { key: "mixedContent.noUrl" } };
    }
    if (protocol !== "https:") {
      return { status: "unknown", detail: { key: "mixedContent.notHttps" } };
    }
    if (!hasHtml(facts) || facts.html.mixedContent === null || facts.html.mixedContent === undefined) {
      return { status: "unknown", detail: { key: "mixedContent.unknown" } };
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
      return { status: "unknown", detail: { key: "mixedContent.invalid" } };
    }

    if (count === 0) {
      return { status: "ok", detail: { key: "mixedContent.ok" } };
    }

    return {
      status: "problem",
      detail: { key: "mixedContent.problem", params: { count } },
      evidence,
    };
  },
};

const hstsRule = {
  id: "hsts",
  category: "security",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.hsts;
    if (value === null || value === undefined) {
      return { status: "unknown", detail: { key: "hsts.unknown" } };
    }
    if (value === true) {
      return { status: "ok", detail: { key: "hsts.ok" } };
    }
    return { status: "improve", detail: { key: "hsts.improve" } };
  },
};

const nosniffRule = {
  id: "nosniff",
  category: "security",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.nosniff;
    if (value === null || value === undefined) {
      return { status: "unknown", detail: { key: "nosniff.unknown" } };
    }
    if (value === true) {
      return { status: "ok", detail: { key: "nosniff.ok" } };
    }
    return { status: "improve", detail: { key: "nosniff.improve" } };
  },
};

const frameProtectionRule = {
  id: "frame-protection",
  category: "security",
  weight: 1,
  evaluate(facts) {
    const value = facts?.headers?.frameProtection;
    if (value === null || value === undefined) {
      return { status: "unknown", detail: { key: "frameProtection.unknown" } };
    }
    if (value === true) {
      return { status: "ok", detail: { key: "frameProtection.ok" } };
    }
    return { status: "improve", detail: { key: "frameProtection.improve" } };
  },
};

export const securityRules = [
  httpsRule,
  httpsRedirectRule,
  mixedContentRule,
  hstsRule,
  nosniffRule,
  frameProtectionRule,
];
