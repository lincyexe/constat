// Small helpers shared by the rules. No external dependency.

export const KB = 1024;
export const MB = 1024 * 1024;
export const MAX_TEXT_LENGTH = 300;
export const MAX_EVIDENCE_ITEMS = 5;

// Tells whether the html object contains at least one fact that was really measured.
export function hasHtml(facts) {
  if (!facts || !facts.html || typeof facts.html !== "object") {
    return false;
  }
  return Object.values(facts.html).some((value) => value !== null && value !== undefined);
}

export function isJsRendered(facts) {
  return facts?.html?.jsRendered === true;
}

export function jsRenderedResult() {
  return {
    status: "unknown",
    detail: { key: "jsRendered" },
  };
}

export function getProtocol(url) {
  if (typeof url !== "string" || !url.trim()) {
    return null;
  }
  try {
    return new URL(url).protocol;
  } catch {
    return null;
  }
}

export function getHostname(url) {
  if (typeof url !== "string" || !url.trim()) {
    return "";
  }
  try {
    return new URL(url).hostname.toLowerCase().replace(/\.+$/, "");
  } catch {
    return "";
  }
}

export function clipText(text, max = MAX_TEXT_LENGTH) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) {
    return clean;
  }
  return `${clean.slice(0, max - 1)}…`;
}

export function sanitizeEvidence(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .map((item) => clipText(item))
    .filter(Boolean)
    .slice(0, MAX_EVIDENCE_ITEMS);
}
