// Fonctions pures d'aide pour lib/page.js : URL relatives, srcset, dimensions, nettoyage de texte
// et synthèse des éléments interactifs (liens, boutons, champs, aria-labelledby).

import { decodeHtmlEntities } from "./html.js";
import {
  QUICK_LINK_RE,
  normalizeForMatch,
  matchLegalLink,
  matchPrivacyLink,
  matchContactLink,
} from "./patterns.js";

const MAX_TEXT_LENGTH = 300;
const MAX_ELEMENT_TEXT_JOIN = 1000;
const MAX_LABELLEDBY_IDS = 16;
const MAX_HREF_MATCH_LENGTH = 2048;

const ROBOTS_VALUE_DIRECTIVES = new Set([
  "max-snippet",
  "max-image-preview",
  "max-video-preview",
  "unavailable_after",
]);

/**
 * Filtre un en-tête X-Robots-Tag ou meta robots pour ne garder que les directives
 * applicables à tous les robots ou explicitement à Googlebot (ignore GPTBot, bingbot, etc.).
 */
export function extractGoogleRobotsDirectives(raw) {
  if (!raw || typeof raw !== "string") return "";
  const kept = [];
  let currentBot = "*";

  for (const rawPart of raw.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;

    const colon = part.indexOf(":");
    let directive = part;
    if (colon > 0) {
      const prefix = part.slice(0, colon).trim().toLowerCase();
      if (/^[a-z0-9_-]+$/.test(prefix) && !ROBOTS_VALUE_DIRECTIVES.has(prefix)) {
        currentBot = prefix;
        directive = part.slice(colon + 1).trim();
      }
    }

    if (directive && (currentBot === "*" || currentBot === "googlebot")) {
      kept.push(directive);
    }
  }

  return kept.join(", ");
}

/** Décode les entités HTML d'un attribut d'URL (ex. &amp;) uniquement si nécessaire. */
export function cleanUrlAttr(val) {
  if (!val) return "";
  return (val.includes("&") ? decodeHtmlEntities(val) : val).trim();
}

export function isSpaceCode(c) {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 160;
}

export function hasNonWhitespace(str) {
  for (let i = 0; i < str.length; i++) {
    if (!isSpaceCode(str.charCodeAt(i))) return true;
  }
  return false;
}

export function cleanText(str) {
  if (!str) return "";
  const decoded = str.includes("&") ? decodeHtmlEntities(str) : str;
  // Chemin rapide si aucun saut de ligne, tabulation, espace insécable ou double espace.
  if (!/[\t\n\r\f\u00a0]|  /.test(decoded)) return decoded.trim();
  return decoded.replace(/\s+/g, " ").trim();
}

export function cut300(str) {
  return !str || str.length <= MAX_TEXT_LENGTH ? str || "" : str.slice(0, MAX_TEXT_LENGTH);
}

function safeDecodeUri(str) {
  if (!str.includes("%")) return str;
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

export function isIgnoredScheme(raw) {
  const s = raw.trim();
  if (!s || s.charCodeAt(0) === 35) return true;
  const colon = s.indexOf(":");
  if (colon === -1 || colon > 12) return false;
  const scheme = s.slice(0, colon + 1).toLowerCase();
  return (
    scheme === "data:" || scheme === "blob:" || scheme === "javascript:" ||
    scheme === "mailto:" || scheme === "tel:"
  );
}

/** Résout une URL relative, avec chemin rapide sans `new URL()` pour les chemins simples "/...". */
export function resolveUrl(raw, baseUrl, baseOrigin = "") {
  if (!raw) return null;
  const trimmed = cleanUrlAttr(raw);
  if (!trimmed || isIgnoredScheme(trimmed)) return null;

  if (baseOrigin && trimmed.charCodeAt(0) === 47 && trimmed.charCodeAt(1) !== 47) {
    let simple = true;
    let hashIdx = -1;
    for (let i = 0; i < trimmed.length; i++) {
      const c = trimmed.charCodeAt(i);
      if (c === 35) {
        hashIdx = i;
        break;
      }
      if (
        c <= 32 || c >= 127 || c === 92 || c === 34 ||
        c === 60 || c === 62 || c === 96 || c === 123 || c === 125
      ) {
        simple = false;
        break;
      }
      if (c === 46 && trimmed.charCodeAt(i - 1) === 47) {
        const next = trimmed.charCodeAt(i + 1);
        if (next === 46 || next === 47 || Number.isNaN(next)) {
          simple = false;
          break;
        }
      }
    }
    if (simple) return baseOrigin + (hashIdx === -1 ? trimmed : trimmed.slice(0, hashIdx));
  }

  try {
    const u = new URL(trimmed, baseUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    return u.href;
  } catch {
    return null;
  }
}

export function resolveBaseUrl(finalUrl, baseHrefRaw) {
  let baseUrl = finalUrl;
  if (baseHrefRaw) {
    try {
      const parsed = new URL(baseHrefRaw, finalUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") baseUrl = parsed.href;
    } catch {
      // Base invalide : on garde finalUrl.
    }
  }
  let baseOrigin = "";
  try {
    baseOrigin = new URL(baseUrl).origin;
  } catch {
    baseOrigin = "";
  }
  return { baseUrl, baseOrigin };
}

/** Extrait les URL d'un attribut srcset (gère les virgules dans les URL type CDN). */
export function parseSrcsetUrls(srcset) {
  if (!srcset) return [];
  const urls = [];
  let i = 0;
  const len = srcset.length;

  while (i < len) {
    while (i < len && (srcset.charCodeAt(i) === 44 || isSpaceCode(srcset.charCodeAt(i)))) i++;
    if (i >= len) break;
    const start = i;
    while (i < len && !isSpaceCode(srcset.charCodeAt(i))) i++;
    let url = srcset.slice(start, i);

    if (url.endsWith(",")) {
      let end = url.length;
      while (end > 0 && url.charCodeAt(end - 1) === 44) end--;
      url = url.slice(0, end);
      if (url && !isIgnoredScheme(url)) urls.push(url);
      continue;
    }
    if (url && !isIgnoredScheme(url)) urls.push(url);
    while (i < len && srcset.charCodeAt(i) !== 44) i++;
    if (i < len && srcset.charCodeAt(i) === 44) i++;
  }
  return urls;
}

export function hasDimensionAttr(val) {
  if (!val) return false;
  let i = 0;
  let end = val.length;
  while (i < end && isSpaceCode(val.charCodeAt(i))) i++;
  while (end > i && isSpaceCode(val.charCodeAt(end - 1))) end--;
  if (i >= end) return false;

  if (
    end - i >= 3 &&
    (val.charCodeAt(end - 2) === 112 || val.charCodeAt(end - 2) === 80) &&
    (val.charCodeAt(end - 1) === 120 || val.charCodeAt(end - 1) === 88)
  ) {
    end -= 2;
  }

  let digits = 0;
  let sawDot = false;
  for (; i < end; i++) {
    const c = val.charCodeAt(i);
    if (c >= 48 && c <= 57) digits += 1;
    else if (c === 46 && !sawDot && digits > 0 && i + 1 < end) sawDot = true;
    else return false;
  }
  return digits > 0;
}

/** Recolle une tranche [start, end) du tableau des textes visibles (bornée à 1 000 caractères). */
export function joinTextRange(visibleTexts, start, end) {
  if (end <= start) return "";
  if (end === start + 1) return cleanText(visibleTexts[start]);
  let out = "";
  for (let i = start; i < end; i++) {
    out += visibleTexts[i];
    if (out.length >= MAX_ELEMENT_TEXT_JOIN) break;
  }
  return cleanText(out);
}

/**
 * Calcule les noms accessibles des liens, boutons et champs, ainsi que les liens légaux/contact.
 * Les textes d'id ne sont résolus que pour les id effectivement cités par aria-labelledby.
 */
export function summarizeInteractive(state, visibleTexts, baseUrl, baseOrigin) {
  const endPos = visibleTexts.length;
  const idTextCache = new Map();

  function resolveLabelledBy(labelledBy) {
    if (!labelledBy) return "";
    const parts = [];
    let totalLen = 0;
    let idCount = 0;
    let i = 0;
    const len = labelledBy.length;

    while (i < len && idCount < MAX_LABELLEDBY_IDS && totalLen < MAX_TEXT_LENGTH) {
      while (i < len && isSpaceCode(labelledBy.charCodeAt(i))) i += 1;
      if (i >= len) break;
      const start = i;
      while (i < len && !isSpaceCode(labelledBy.charCodeAt(i))) i += 1;
      const refId = labelledBy.slice(start, i);
      idCount += 1;

      let resolved = idTextCache.get(refId);
      if (resolved === undefined) {
        const entry = state.idElements.get(refId);
        if (!entry) {
          resolved = "";
        } else {
          const text =
            entry.directLabel ||
            joinTextRange(visibleTexts, entry.startIdx, entry.endIdx === -1 ? endPos : entry.endIdx);
          resolved = text ? cut300(text) : "";
        }
        idTextCache.set(refId, resolved);
      }
      if (resolved) {
        parts.push(resolved);
        totalLen += resolved.length + 1;
      }
    }
    return cut300(parts.join(" ").trim());
  }

  let linksWithoutName = 0;
  let legalLink = null;
  let privacyLink = null;
  let contactLink = null;

  for (const link of state.links) {
    const visibleText = joinTextRange(visibleTexts, link.startIdx, link.endIdx);
    const accessibleName = cut300(
      visibleText || link.ariaLabel || resolveLabelledBy(link.labelledBy) || link.title || link.imgAlt || link.childLabel,
    );
    if (!accessibleName && !link.hidden) linksWithoutName += 1;
    if (legalLink && privacyLink && contactLink) continue;

    const matchHref =
      link.rawHref.length > MAX_HREF_MATCH_LENGTH
        ? link.rawHref.slice(0, MAX_HREF_MATCH_LENGTH)
        : link.rawHref;
    if (!QUICK_LINK_RE.test(accessibleName) && !QUICK_LINK_RE.test(matchHref)) continue;

    const lowerHref = matchHref.toLowerCase();
    const isMailtoOrTel = lowerHref.startsWith("mailto:") || lowerHref.startsWith("tel:");
    const normText = normalizeForMatch(accessibleName);
    const normHref = normalizeForMatch(safeDecodeUri(matchHref));

    let resolvedHref = null;
    const getHref = () => {
      if (resolvedHref === null) {
        resolvedHref = isMailtoOrTel
          ? link.rawHref
          : resolveUrl(link.rawHref, baseUrl, baseOrigin) || link.rawHref;
      }
      return resolvedHref;
    };

    if (!legalLink && matchLegalLink(normText, normHref)) {
      legalLink = { text: cut300(accessibleName), href: cut300(getHref()) };
    }
    if (!privacyLink && matchPrivacyLink(normText, normHref)) {
      privacyLink = { text: cut300(accessibleName), href: cut300(getHref()) };
    }
    if (!contactLink && matchContactLink(normText, normHref, isMailtoOrTel)) {
      contactLink = { text: cut300(accessibleName), href: cut300(getHref()) };
    }
  }

  let buttonsWithoutName = 0;
  for (const btn of state.buttons) {
    const name =
      joinTextRange(visibleTexts, btn.startIdx, btn.endIdx) ||
      btn.ariaLabel || resolveLabelledBy(btn.labelledBy) || btn.title || btn.imgAlt || btn.childLabel;
    if (!name && !btn.hidden) buttonsWithoutName += 1;
  }

  let fieldsWithoutLabel = 0;
  for (const field of state.fields) {
    const hasLabel =
      field.hasDirectLabel ||
      Boolean(resolveLabelledBy(field.labelledBy)) ||
      Boolean(field.wrappingLabel && field.wrappingLabel.hasContent) ||
      Boolean(field.id && state.labelForIds.has(field.id));
    if (!hasLabel) fieldsWithoutLabel += 1;
  }

  return { linksWithoutName, buttonsWithoutName, fieldsWithoutLabel, legalLink, privacyLink, contactLink };
}

/**
 * Calcule le nombre de ressources http:// sur une page https:// et déduplique les ressources.
 */
export function collectMixedAndResources(state, finalUrl, baseUrl, baseOrigin) {
  const isHttpsPage = finalUrl.startsWith("https:");
  const baseIsHttp = baseUrl.startsWith("http://");
  const mixedSet = new Set();
  if (isHttpsPage) {
    for (const raw of state.rawMixedCandidates) {
      if (!baseIsHttp && !raw.toLowerCase().startsWith("http:")) continue;
      const resolved = resolveUrl(raw, baseUrl, baseOrigin);
      if (resolved && resolved.startsWith("http://")) mixedSet.add(resolved);
    }
  }

  const resourceMap = new Map();
  for (const item of state.rawResources) {
    const resolved = resolveUrl(item.raw, baseUrl, baseOrigin);
    if (resolved && !resourceMap.has(resolved)) {
      resourceMap.set(resolved, { url: resolved, type: item.type });
    }
  }

  return { mixedContent: mixedSet.size, resources: Array.from(resourceMap.values()) };
}
