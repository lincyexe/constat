import {
  clipText,
  getHostname,
  hasHtml,
  isJsRendered,
  jsRenderedResult,
  sanitizeEvidence,
} from "./helpers.js";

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

// Les mentions légales / Impressum sont exigées en France, en Allemagne et en Autriche.
function requiresStrictLegalNotice(facts) {
  const lang = typeof facts?.html?.lang === "string" ? facts.html.lang.trim().toLowerCase() : "";
  if (/^(?:fr|de)(?:$|[-_])/.test(lang)) {
    return true;
  }
  const host = getHostname(facts?.finalUrl || facts?.requestedUrl);
  return host.endsWith(".fr") || host.endsWith(".de") || host.endsWith(".at");
}

const legalRule = {
  id: "legal",
  category: "confiance",
  weight: 3,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "legal.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (hasLink(facts.html.legalLink)) {
      return {
        status: "ok",
        detail: { key: "legal.ok" },
        evidence: linkEvidence(facts.html.legalLink),
      };
    }
    if (facts.html.truncated === true) {
      return { status: "unknown", detail: { key: "legal.truncated" } };
    }
    return {
      status: requiresStrictLegalNotice(facts) ? "problem" : "improve",
      detail: { key: "legal.missing" },
    };
  },
};

const contactRule = {
  id: "contact",
  category: "confiance",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts)) {
      return { status: "unknown", detail: { key: "contact.unknown" } };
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
      return { status: "unknown", detail: { key: "contact.allUnknown" } };
    }

    const found = [];
    if (phone === true) found.push("phone");
    if (email === true) found.push("email");
    if (form === true) found.push("form");
    if (hasLink(contactLink)) found.push("contactLink");

    if (found.length === 0 && facts.html.truncated === true) {
      return { status: "unknown", detail: { key: "contact.truncated" } };
    }
    if (found.length === 0) {
      return { status: "problem", detail: { key: "contact.missing" } };
    }

    return {
      status: "ok",
      detail: { key: "contact.ok", params: { found } },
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
      return { status: "unknown", detail: { key: "privacy.unknown" } };
    }
    if (isJsRendered(facts)) {
      return jsRenderedResult();
    }
    if (hasLink(facts.html.privacyLink)) {
      return {
        status: "ok",
        detail: { key: "privacy.ok" },
        evidence: linkEvidence(facts.html.privacyLink),
      };
    }
    if (facts.html.truncated === true) {
      return { status: "unknown", detail: { key: "privacy.truncated" } };
    }
    return { status: "problem", detail: { key: "privacy.missing" } };
  },
};

const trackersRule = {
  id: "trackers",
  category: "confiance",
  weight: 2,
  evaluate(facts) {
    if (!hasHtml(facts) || !Array.isArray(facts.html.trackers)) {
      return { status: "unknown", detail: { key: "trackers.unknown" } };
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
      return { status: "ok", detail: { key: "trackers.none" } };
    }

    if (consentTool) {
      return {
        status: "ok",
        detail: {
          key: "trackers.withConsent",
          params: { count: trackers.length, consentTool: clipText(consentTool, 80) },
        },
        evidence: sanitizeEvidence(trackers),
      };
    }

    // Jamais "problem" : on ne voit pas ce qui se passe après le clic du visiteur.
    return {
      status: "improve",
      detail: {
        key: "trackers.withoutConsent",
        params: { count: trackers.length },
      },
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
      return { status: "unknown", detail: { key: "favicon.unknown" } };
    }
    const value = facts.html.favicon;
    const hasFavicon =
      typeof value === "string" ? value.trim().length > 0 : Boolean(value);

    if (hasFavicon) {
      return { status: "ok", detail: { key: "favicon.ok" } };
    }
    return { status: "improve", detail: { key: "favicon.improve" } };
  },
};

export const confianceRules = [
  legalRule,
  contactRule,
  privacyRule,
  trackersRule,
  faviconRule,
];
