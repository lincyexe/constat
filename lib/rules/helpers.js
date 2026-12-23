// Petits utilitaires partagés par les règles. Aucune dépendance externe.

export const KB = 1024;
export const MB = 1024 * 1024;
export const MAX_TEXT_LENGTH = 300;
export const MAX_EVIDENCE_ITEMS = 5;

// Indique si l'objet html contient au moins un fait réellement mesuré.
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
    detail: "Cette page est remplie par JavaScript\u00a0: son contenu visible n'a pas pu être vérifié.",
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

export function clipText(text, max = MAX_TEXT_LENGTH) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) {
    return clean;
  }
  return `${clean.slice(0, max - 1)}…`;
}

export function formatInt(number) {
  return Math.round(number)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
}

export function formatBytes(bytes) {
  if (bytes >= MB) {
    const value = (bytes / MB).toFixed(1).replace(".", ",");
    return `${value} Mo`;
  }
  if (bytes >= KB) {
    return `${formatInt(Math.round(bytes / KB))} Ko`;
  }
  return `${formatInt(bytes)} octets`;
}

export function formatResourceEvidence(item) {
  const url = clipText(item.url || "ressource", 260);
  return clipText(`${url} (${formatBytes(item.bytes)})`);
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
