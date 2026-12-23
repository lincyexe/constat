// Collecte les faits bruts d'une page d'accueil sans porter de jugement.
// Conçu pour Cloudflare Pages Functions : HTMLRewriter en flux, budget de 40 sous-requêtes.

import { checkUrl, hasExplicitProtocol } from "./guard.js";

export const USER_AGENT = "Constat/1.0 (+https://github.com/lincyexe/constat)";

const MAX_SUBREQUESTS = 40;
const MAX_REDIRECTS = 5;
const MAX_AUX_REDIRECTS = 3;
const MAX_RESOURCES = 25;
const MAX_CONCURRENCY = 5;
const MAX_HTML_BYTES = 1024 * 1024;
const MAX_ROBOTS_BYTES = 128 * 1024;
const MAX_TEXT_LENGTH = 300;
const MAX_HEADING_LEVELS = 200;
const MAX_H1_COUNT = 20;
const MAX_ID_TEXTS = 5000;
const MAX_INLINE_SCRIPT_SCAN = 32768;
const PRESCAN_BYTES = 2048;

const DEFAULT_PAGE_TIMEOUT_MS = 8000;
const DEFAULT_RESOURCE_TIMEOUT_MS = 4000;
const DEFAULT_TOTAL_TIMEOUT_MS = 20000;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const REFUSED_STATUSES = new Set([401, 403, 429, 503]);
// Cloudflare répond lui-même avec ces codes quand le site est injoignable.
const CLOUDFLARE_TIMEOUT_STATUSES = new Set([522, 524]);
const CLOUDFLARE_NETWORK_STATUSES = new Set([520, 521, 523, 525, 526, 530]);
const MAX_MEASURED_IMAGES = 15;
const NON_FIELD_INPUT_TYPES = new Set(["hidden", "submit", "button", "reset", "image"]);
const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img",
  "input", "link", "meta", "param", "source", "track", "wbr",
]);
const SKIP_TEXT_TAGS = new Set(["head", "title", "script", "style", "noscript", "template"]);

const SPA_CONTAINER_IDS = new Set([
  "root",
  "app",
  "__next",
  "__nuxt",
  "___gatsby",
  "svelte",
  "app-root",
  "main-app",
  "vue-app",
  "react-root",
]);

const CHALLENGE_IDS = new Set([
  "challenge-running",
  "cf-challenge-running",
  "challenge-form",
  "challenge-error-title",
  "px-captcha",
]);

const CHALLENGE_TITLES = [
  "just a moment",
  "un instant",
  "attention required! | cloudflare",
  "ddos-guard",
  "pardon our interruption",
  "checking your browser",
  "verify you are human",
  "please verify you are a human",
];

const CHALLENGE_URL_PATTERNS = [
  "/cdn-cgi/challenge-platform/",
  "geo.captcha-delivery.com",
  "captcha-delivery.com/captcha",
  "datadome.co/captcha",
  "captcha.px-cdn.net",
  "_incapsula_resource",
];

const TRACKER_URL_RULES = [
  { name: "Google Analytics", patterns: ["google-analytics.com", "analytics.google.com", "googletagmanager.com/gtag/js?id=g-", "googletagmanager.com/gtag/js?id=ua-"] },
  { name: "Google Tag Manager", patterns: ["googletagmanager.com/gtm.js", "googletagmanager.com/ns.html"] },
  { name: "Google Ads", patterns: ["googleadservices.com", "googlesyndication.com", "doubleclick.net", "googletagmanager.com/gtag/js?id=aw-"] },
  { name: "Meta Pixel", patterns: ["connect.facebook.net", "facebook.com/tr"] },
  { name: "TikTok Pixel", patterns: ["analytics.tiktok.com"] },
  { name: "LinkedIn Insight", patterns: ["snap.licdn.com", "px.ads.linkedin.com"] },
  { name: "Hotjar", patterns: ["static.hotjar.com", "script.hotjar.com"] },
  { name: "Microsoft Clarity", patterns: ["clarity.ms/tag/", "www.clarity.ms"] },
  { name: "Pinterest Tag", patterns: ["s.pinimg.com/ct/", "ct.pinterest.com"] },
  { name: "Snapchat Pixel", patterns: ["sc-static.net/scevent"] },
  { name: "X Pixel", patterns: ["static.ads-twitter.com", "analytics.twitter.com"] },
  { name: "Criteo", patterns: ["static.criteo.net"] },
  { name: "HubSpot", patterns: ["js.hs-scripts.com", "js.hs-analytics.net", "js-eu1.hs-scripts.com"] },
  { name: "Matomo", patterns: ["matomo.js", "piwik.js"] },
  { name: "Mixpanel", patterns: ["cdn.mxpnl.com"] },
  { name: "Amplitude", patterns: ["cdn.amplitude.com"] },
  { name: "Segment", patterns: ["cdn.segment.com"] },
  { name: "Brevo", patterns: ["sibautomation.com", "brevo.com/js/sdk-loader"] },
];

const TRACKER_INLINE_RULES = [
  { name: "Google Analytics", re: /\bgtag\s*\(\s*['"]config['"]\s*,\s*['"](?:G|UA)-/i },
  { name: "Google Analytics", re: /\bga\s*\(\s*['"]create['"]/i },
  { name: "Google Tag Manager", re: /googletagmanager\.com\/gtm\.js|['"]GTM-[A-Z0-9]+['"]/i },
  { name: "Google Ads", re: /\bgtag\s*\(\s*['"]config['"]\s*,\s*['"]AW-/i },
  { name: "Meta Pixel", re: /\bfbq\s*\(\s*['"]init['"]/i },
  { name: "TikTok Pixel", re: /\bttq\.load\s*\(/i },
  { name: "LinkedIn Insight", re: /_linkedin_partner_id/i },
  { name: "Hotjar", re: /static\.hotjar\.com|\bhjid\s*:/i },
  { name: "Microsoft Clarity", re: /clarity\.ms\/tag\//i },
  { name: "Pinterest Tag", re: /\bpintrk\s*\(\s*['"]load['"]/i },
  { name: "Snapchat Pixel", re: /\bsnaptr\s*\(\s*['"]init['"]/i },
  { name: "Matomo", re: /_paq\.push\s*\(\s*\[/i },
];

const CONSENT_URL_RULES = [
  { name: "Axeptio", patterns: ["static.axept.io", "client.axept.io"] },
  { name: "Tarteaucitron", patterns: ["tarteaucitron"] },
  { name: "Didomi", patterns: ["sdk.privacy-center.org", "didomi.io"] },
  { name: "Cookiebot", patterns: ["consent.cookiebot.com", "cookiebot.com/uc.js"] },
  { name: "OneTrust", patterns: ["cdn.cookielaw.org", "onetrust.com", "optanon"] },
  { name: "Complianz", patterns: ["complianz-gdpr", "cmplz"] },
  { name: "CookieYes", patterns: ["cdn-cookieyes.com", "cookieyes.com"] },
  { name: "Quantcast", patterns: ["quantcast.mgr.consensu.org", "cmp.quantcast.com"] },
  { name: "Orejime", patterns: ["orejime"] },
  { name: "Klaro", patterns: ["klaro"] },
  { name: "Usercentrics", patterns: ["app.usercentrics.eu", "web.cmp.usercentrics.eu"] },
  { name: "Iubenda", patterns: ["cdn.iubenda.com/cs/", "iubenda.com/cookie"] },
  { name: "Sirdata", patterns: ["cache.consentframework.com", "sirdata"] },
  { name: "Borlabs Cookie", patterns: ["borlabs-cookie"] },
  { name: "Cookie Notice", patterns: ["cookie-law-info", "cookie-notice"] },
];

const CONSENT_INLINE_RULES = [
  { name: "Axeptio", re: /\baxeptioSettings\b|static\.axept\.io/i },
  { name: "Tarteaucitron", re: /\btarteaucitron\.init\b/i },
  { name: "Didomi", re: /\bdidomiConfig\b|sdk\.privacy-center\.org/i },
  { name: "Cookiebot", re: /\bCybotCookiebot\b|consent\.cookiebot\.com/i },
  { name: "OneTrust", re: /\bOneTrust\b|cdn\.cookielaw\.org/i },
  { name: "Complianz", re: /\bcmplz_/i },
  { name: "CookieYes", re: /cdn-cookieyes\.com|\bcookieyes\b/i },
  { name: "Quantcast", re: /quantcast\.mgr\.consensu\.org|__tcfapi/i },
  { name: "Orejime", re: /\borejimeConfig\b|\borejime\.init\b/i },
  { name: "Klaro", re: /\bklaroConfig\b/i },
];

const CONSENT_ID_MAP = new Map([
  ["axeptio_overlay", "Axeptio"],
  ["tarteaucitronroot", "Tarteaucitron"],
  ["didomi-host", "Didomi"],
  ["cybotcookiebotdialog", "Cookiebot"],
  ["onetrust-consent-sdk", "OneTrust"],
  ["cmplz-cookiebanner-container", "Complianz"],
  ["cky-consent", "CookieYes"],
  ["qc-cmp2-container", "Quantcast"],
  ["orejime", "Orejime"],
  ["klaro", "Klaro"],
  ["usercentrics-root", "Usercentrics"],
  ["iubenda-cs-banner", "Iubenda"],
  ["borlabscookiebox", "Borlabs Cookie"],
]);

const GENERATOR_URL_HINTS = [
  { name: "WordPress", patterns: ["/wp-content/", "/wp-includes/"] },
  { name: "Shopify", patterns: ["cdn.shopify.com"] },
  { name: "Wix", patterns: ["static.wixstatic.com"] },
  { name: "Squarespace", patterns: ["static1.squarespace.com"] },
  { name: "Webflow", patterns: ["website-files.com"] },
  { name: "PrestaShop", patterns: ["/modules/ps_", "prestashop"] },
];

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë",
  agrave: "à", acirc: "â", auml: "ä", aelig: "æ",
  ccedil: "ç", icirc: "î", iuml: "ï",
  ocirc: "ô", ouml: "ö", oelig: "œ",
  ugrave: "ù", ucirc: "û", uuml: "ü",
  Eacute: "É", Egrave: "È", Ecirc: "Ê", Agrave: "À", Ccedil: "Ç", OElig: "Œ",
  rsquo: "’", lsquo: "‘", laquo: "«", raquo: "»",
  ndash: "–", mdash: "—", hellip: "…", euro: "€", copy: "©",
};

const FRENCH_PHONE_RE =
  /(?:^|[^\d+])(?:(?:\+|00)\s*33\s*(?:\(0\)\s*)?[1-9]|0[1-9])(?:[\s.\-\u00a0\u202f]?\d{2}){4}(?!\d)/;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

export class AuditError extends Error {
  /**
   * @param {string} code
   * @param {string} [message]
   */
  constructor(code, message = code) {
    super(message);
    this.name = "AuditError";
    this.code = code;
  }
}

/** Décode les entités HTML courantes (HTMLRewriter ne les décode pas). */
function decodeHtmlEntities(str) {
  if (!str || !str.includes("&")) return str || "";
  return str.replace(/&(#x[0-9a-f]+|#\d+|[a-zA-Z]+);/g, (full, entity) => {
    if (entity[0] === "#") {
      const codePoint =
        entity[1] === "x" || entity[1] === "X"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      if (Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
        return String.fromCodePoint(codePoint);
      }
      return full;
    }
    return NAMED_ENTITIES[entity] ?? full;
  });
}

function cleanText(str) {
  if (!str) return "";
  return decodeHtmlEntities(str).replace(/\s+/g, " ").trim();
}

function cut300(str) {
  if (!str) return "";
  return str.length <= MAX_TEXT_LENGTH ? str : str.slice(0, MAX_TEXT_LENGTH);
}

function normalizeForMatch(str) {
  if (!str) return "";
  return decodeHtmlEntities(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function safeDecodeUri(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

function isIgnoredScheme(raw) {
  const lower = raw.trim().toLowerCase();
  return (
    !lower ||
    lower.startsWith("data:") ||
    lower.startsWith("blob:") ||
    lower.startsWith("javascript:") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:") ||
    lower.startsWith("#")
  );
}

function resolveUrl(raw, baseUrl) {
  if (!raw || isIgnoredScheme(raw)) return null;
  try {
    const u = new URL(raw.trim(), baseUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hash = "";
    return u.href;
  } catch {
    return null;
  }
}

/**
 * Extrait les URL d'un attribut srcset (gère les virgules dans les URL type CDN).
 * @param {string} srcset
 * @returns {string[]}
 */
function parseSrcsetUrls(srcset) {
  if (!srcset) return [];
  const urls = [];
  let i = 0;
  const len = srcset.length;

  while (i < len) {
    while (i < len && (srcset[i] === "," || /\s/.test(srcset[i]))) i++;
    if (i >= len) break;

    const start = i;
    while (i < len && !/\s/.test(srcset[i])) i++;
    let url = srcset.slice(start, i);

    // Si l'URL se termine par une virgule, c'est un séparateur sans descripteur.
    if (url.endsWith(",")) {
      url = url.replace(/,+$/, "");
      if (url && !isIgnoredScheme(url)) urls.push(url);
      continue;
    }

    if (url && !isIgnoredScheme(url)) urls.push(url);

    // Avance jusqu'à la virgule séparant le candidat suivant.
    while (i < len && srcset[i] !== ",") i++;
    if (i < len && srcset[i] === ",") i++;
  }

  return urls;
}

async function cancelBody(res) {
  try {
    if (res && res.body && !res.bodyUsed) {
      await res.body.cancel();
    }
  } catch {
    // Corps déjà consommé ou annulé.
  }
}

function isAbortError(err, signal) {
  if (signal && signal.aborted) return true;
  if (!err) return false;
  return err.name === "AbortError" || err.name === "TimeoutError";
}

function createBudget(now, totalTimeoutMs) {
  return {
    used: 0,
    max: MAX_SUBREQUESTS,
    deadline: now() + totalTimeoutMs,
  };
}

/**
 * Lance une requête contrôlée par le garde, le budget de 40 sous-requêtes et AbortSignal.
 */
async function guardedFetch(url, options) {
  const { fetchFn, budget, now, timeoutMs, method = "GET", headers = {} } = options;

  const checked = checkUrl(url, { allowImplicitProtocol: false });
  if (!checked.ok) {
    return { ok: false, reason: "blocked", code: checked.code };
  }

  const remaining = budget.deadline - now();
  if (remaining <= 0) {
    return { ok: false, reason: "timeout" };
  }
  if (budget.used >= budget.max) {
    return { ok: false, reason: "budget" };
  }

  budget.used += 1;
  const controller = new AbortController();
  const effectiveMs = Math.max(1, Math.min(timeoutMs, remaining));
  const timer = setTimeout(() => {
    controller.abort(new DOMException("Timeout", "AbortError"));
  }, effectiveMs);

  const clearTimer = () => clearTimeout(timer);

  try {
    const response = await fetchFn(checked.url, {
      method,
      redirect: "manual",
      headers: { "User-Agent": USER_AGENT, ...headers },
      signal: controller.signal,
    });
    const failure = cloudflareFailure(response.status);
    if (failure) {
      await cancelBody(response);
      clearTimer();
      return { ok: false, reason: failure };
    }
    return { ok: true, response, url: checked.url, clearTimer, signal: controller.signal };
  } catch (err) {
    clearTimer();
    if (isAbortError(err, controller.signal)) {
      return { ok: false, reason: "timeout" };
    }
    return { ok: false, reason: "network" };
  }
}

function cloudflareFailure(status) {
  if (CLOUDFLARE_TIMEOUT_STATUSES.has(status)) return "timeout";
  if (CLOUDFLARE_NETWORK_STATUSES.has(status)) return "network";
  return null;
}

function isAntiBotHeaders(headers) {
  const cfMitigated = (headers.get("cf-mitigated") || "").toLowerCase();
  if (cfMitigated.includes("challenge")) return true;
  const datadome = (headers.get("x-datadome") || "").toLowerCase();
  if (datadome === "protected") return true;
  const waf = (headers.get("x-amzn-waf-action") || "").toLowerCase();
  if (waf === "challenge" || waf === "captcha") return true;
  return false;
}

function isHtmlContentType(contentType) {
  if (!contentType) return false;
  const mime = contentType.split(";")[0].trim().toLowerCase();
  return mime === "text/html" || mime === "application/xhtml+xml";
}

function extractCharsetFromContentType(contentType) {
  if (!contentType) return null;
  const match = /charset\s*=\s*["']?([^\s;"']+)/i.exec(contentType);
  return match ? match[1].trim().toLowerCase() : null;
}

function normalizeCharset(label) {
  if (!label) return null;
  const lower = label.trim().toLowerCase();
  // Selon le standard WHATWG Encoding, iso-8859-1 / latin1 correspondent à windows-1252.
  const mapped =
    lower === "iso-8859-1" || lower === "latin1" || lower === "latin-1" || lower === "iso8859-1"
      ? "windows-1252"
      : lower;
  try {
    new TextDecoder(mapped);
    return mapped;
  } catch {
    return null;
  }
}

function sniffCharsetFromBytes(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return "utf-8";
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return "utf-16be";
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return "utf-16le";
  }

  // Décodage ASCII/latin1 sur les 2 premiers Ko uniquement pour trouver <meta charset>.
  let ascii = "";
  const limit = Math.min(bytes.length, PRESCAN_BYTES);
  for (let i = 0; i < limit; i++) {
    ascii += String.fromCharCode(bytes[i]);
  }

  const direct = /<meta\b[^>]*\bcharset\s*=\s*["']?\s*([a-zA-Z0-9._-]+)/i.exec(ascii);
  if (direct) {
    const valid = normalizeCharset(direct[1]);
    if (valid) return valid;
  }

  const httpEquiv =
    /<meta\b[^>]*http-equiv\s*=\s*["']?content-type["']?[^>]*content\s*=\s*["'][^"']*charset\s*=\s*([a-zA-Z0-9._-]+)/i.exec(
      ascii,
    ) ||
    /<meta\b[^>]*content\s*=\s*["'][^"']*charset\s*=\s*([a-zA-Z0-9._-]+)[^"']*["'][^>]*http-equiv\s*=\s*["']?content-type["']?/i.exec(
      ascii,
    );
  if (httpEquiv) {
    const valid = normalizeCharset(httpEquiv[1]);
    if (valid) return valid;
  }

  return null;
}

function concatUint8Arrays(chunks) {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

/**
 * Lit la page principale en suivant les redirections à la main.
 */
async function fetchMainPage(input, context) {
  const { fetchFn, budget, now, pageTimeoutMs } = context;
  const explicitProtocol = hasExplicitProtocol(input);
  const initialCheck = checkUrl(input);
  if (!initialCheck.ok) {
    throw new AuditError(initialCheck.code);
  }

  const requestedUrl = initialCheck.url;
  let currentUrl = requestedUrl;
  let fallbackTried = false;
  const redirects = [];
  const visited = new Set([currentUrl]);
  let startedAt = now();

  while (true) {
    const attempt = await guardedFetch(currentUrl, {
      fetchFn,
      budget,
      now,
      timeoutMs: pageTimeoutMs,
      method: "GET",
      headers: { Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
    });

    if (!attempt.ok) {
      // Si l'utilisateur n'a pas précisé http/https et que https échoue, on essaie http.
      if (
        !explicitProtocol &&
        !fallbackTried &&
        redirects.length === 0 &&
        attempt.reason === "network" &&
        currentUrl.startsWith("https://")
      ) {
        const httpCandidate = `http://${currentUrl.slice("https://".length)}`;
        const httpCheck = checkUrl(httpCandidate, { allowImplicitProtocol: false });
        if (httpCheck.ok) {
          fallbackTried = true;
          currentUrl = httpCheck.url;
          visited.add(currentUrl);
          startedAt = now();
          continue;
        }
      }

      if (attempt.reason === "blocked") {
        throw new AuditError(attempt.code);
      }
      if (attempt.reason === "timeout") {
        throw new AuditError("TIMEOUT");
      }
      throw new AuditError("UNREACHABLE");
    }

    const { response, clearTimer, signal } = attempt;
    const status = response.status;

    if (REDIRECT_STATUSES.has(status) && response.headers.get("location")) {
      const location = response.headers.get("location");
      await cancelBody(response);
      clearTimer();

      if (redirects.length >= MAX_REDIRECTS) {
        throw new AuditError("TOO_MANY_REDIRECTS");
      }

      let resolvedNext;
      try {
        resolvedNext = new URL(location, currentUrl).href;
      } catch {
        throw new AuditError("HTTP_ERROR");
      }

      const nextCheck = checkUrl(resolvedNext, { allowImplicitProtocol: false });
      if (!nextCheck.ok) {
        throw new AuditError(nextCheck.code);
      }

      if (visited.has(nextCheck.url)) {
        throw new AuditError("TOO_MANY_REDIRECTS");
      }

      redirects.push(nextCheck.url);
      visited.add(nextCheck.url);
      currentUrl = nextCheck.url;
      continue;
    }

    const responseMs = Math.max(0, Math.round(now() - startedAt));

    if (REFUSED_STATUSES.has(status)) {
      await cancelBody(response);
      clearTimer();
      throw new AuditError("REFUSED");
    }

    if (status < 200 || status >= 400) {
      await cancelBody(response);
      clearTimer();
      throw new AuditError("HTTP_ERROR");
    }

    if (isAntiBotHeaders(response.headers)) {
      await cancelBody(response);
      clearTimer();
      throw new AuditError("REFUSED");
    }

    if (!isHtmlContentType(response.headers.get("content-type"))) {
      await cancelBody(response);
      clearTimer();
      throw new AuditError("NOT_HTML");
    }

    return {
      response,
      clearTimer,
      signal,
      requestedUrl,
      finalUrl: currentUrl,
      status,
      redirects,
      responseMs,
    };
  }
}

function extractHeadersFacts(headers, finalUrl) {
  const isHttps = finalUrl.startsWith("https:");
  const hstsRaw = headers.get("strict-transport-security") || "";
  const hsts = isHttps ? /max-age\s*=\s*[1-9]\d*/i.test(hstsRaw) : false;

  const nosniffRaw = (headers.get("x-content-type-options") || "").toLowerCase();
  const nosniff = nosniffRaw.includes("nosniff");

  const xfo = (headers.get("x-frame-options") || "").trim().toLowerCase();
  const csp = headers.get("content-security-policy") || "";
  const frameProtection =
    xfo === "deny" ||
    xfo === "sameorigin" ||
    /(?:^|;)\s*frame-ancestors\b/i.test(csp);

  // Le runtime Cloudflare peut retirer content-encoding après décompression :
  // si l'en-tête est absent, on ne peut pas savoir -> null.
  const ce = (headers.get("content-encoding") || "").trim().toLowerCase();
  let compression = null;
  if (/(?:gzip|br|deflate|zstd)/.test(ce)) {
    compression = true;
  } else if (ce === "identity") {
    compression = false;
  }

  return { hsts, nosniff, frameProtection, compression };
}

function matchLegalLink(normText, normHref) {
  const combined = `${normText} ${normHref}`;
  if (
    /\bmentions?[\s_-]*legales?\b/.test(combined) ||
    /\blegal[\s_-]*notice\b/.test(combined) ||
    /\bnotices?[\s_-]*legales?\b/.test(combined) ||
    /\binformations?[\s_-]*legales?\b/.test(combined) ||
    /\binfos?[\s_-]*legales?\b/.test(combined) ||
    /\bimpressum\b/.test(combined) ||
    /(?:^|\/)legal(?:\/|\.html?|$)/.test(normHref)
  ) {
    return true;
  }
  return false;
}

function matchPrivacyLink(normText, normHref) {
  const combined = `${normText} ${normHref}`;
  return (
    combined.includes("confidentialite") ||
    /\bvie[\s_-]*privee\b/.test(combined) ||
    /\bdonnees[\s_-]*personnelles\b/.test(combined) ||
    /\bprotection[\s_-]*des[\s_-]*donnees\b/.test(combined) ||
    /\brgpd\b/.test(combined) ||
    /\bgdpr\b/.test(combined) ||
    /\bprivacy\b/.test(combined)
  );
}

function matchContactLink(normText, normHref, isMailtoOrTel) {
  const target = isMailtoOrTel ? normText : `${normText} ${normHref}`;
  return (
    /\bcontact(?:ez|er|s)?\b/.test(target) ||
    /\bnous[\s_-]*trouver\b/.test(target) ||
    /\bou[\s_-]*nous[\s_-]*trouver\b/.test(target) ||
    /\bcoordonnees\b/.test(target)
  );
}

function checkUrlPatterns(rawUrl, state) {
  if (!rawUrl) return;
  const lower = rawUrl.toLowerCase();

  for (const pat of CHALLENGE_URL_PATTERNS) {
    if (lower.includes(pat)) state.challengeDetected = true;
  }
  for (const rule of TRACKER_URL_RULES) {
    if (rule.patterns.some((p) => lower.includes(p))) {
      state.trackers.add(rule.name);
    }
  }
  if (!state.consentTool) {
    for (const rule of CONSENT_URL_RULES) {
      if (rule.patterns.some((p) => lower.includes(p))) {
        state.consentTool = rule.name;
        break;
      }
    }
  }
  if (!state.generatorHint) {
    for (const rule of GENERATOR_URL_HINTS) {
      if (rule.patterns.some((p) => lower.includes(p))) {
        state.generatorHint = rule.name;
        break;
      }
    }
  }
}

function checkInlineScriptPatterns(snippet, state) {
  for (const rule of TRACKER_INLINE_RULES) {
    if (rule.re.test(snippet)) {
      state.trackers.add(rule.name);
    }
  }
  if (!state.consentTool) {
    for (const rule of CONSENT_INLINE_RULES) {
      if (rule.re.test(snippet)) {
        state.consentTool = rule.name;
        break;
      }
    }
  }
  if (snippet.includes("/cdn-cgi/challenge-platform/") || snippet.includes("geo.captcha-delivery.com")) {
    state.challengeDetected = true;
  }
}

function hasDimensionAttr(val) {
  if (!val) return false;
  return /^\s*\d+(?:\.\d+)?(?:px)?\s*$/i.test(val);
}

/**
 * Prépare un flux HTML borné à 1 Mo et détecte l'encodage (en-tête ou <meta>).
 */
async function prepareHtmlStream(response, streamMeta) {
  const headerCharset = normalizeCharset(
    extractCharsetFromContentType(response.headers.get("content-type")),
  );

  if (!response.body) {
    return {
      stream: new ReadableStream({ start(c) { c.close(); } }),
      charset: headerCharset || "utf-8",
    };
  }

  const reader = response.body.getReader();
  const initialChunks = [];
  let initialBytes = 0;
  let reachedEnd = false;

  // Lit au moins 2 Ko (ou jusqu'à la fin) pour pouvoir détecter <meta charset>.
  while (initialBytes < PRESCAN_BYTES) {
    const { value, done } = await reader.read();
    if (done) {
      reachedEnd = true;
      break;
    }
    if (!value || value.byteLength === 0) continue;

    if (initialBytes + value.byteLength > MAX_HTML_BYTES) {
      const keep = MAX_HTML_BYTES - initialBytes;
      if (keep > 0) {
        initialChunks.push(value.subarray(0, keep));
        initialBytes = MAX_HTML_BYTES;
      }
      streamMeta.truncated = true;
      reachedEnd = true;
      await reader.cancel().catch(() => {});
      break;
    }

    initialChunks.push(value);
    initialBytes += value.byteLength;
  }

  const headBytes = concatUint8Arrays(initialChunks);
  const charset = headerCharset || sniffCharsetFromBytes(headBytes) || "utf-8";
  streamMeta.bytes = headBytes.byteLength;

  let headSent = false;
  const stream = new ReadableStream({
    async pull(controller) {
      if (!headSent) {
        headSent = true;
        if (headBytes.byteLength > 0) {
          controller.enqueue(headBytes);
        }
        if (reachedEnd) {
          controller.close();
        }
        return;
      }

      const { value, done } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      if (!value || value.byteLength === 0) return;

      if (streamMeta.bytes >= MAX_HTML_BYTES) {
        streamMeta.truncated = true;
        await reader.cancel().catch(() => {});
        controller.close();
        return;
      }

      if (streamMeta.bytes + value.byteLength > MAX_HTML_BYTES) {
        const keep = MAX_HTML_BYTES - streamMeta.bytes;
        if (keep > 0) {
          controller.enqueue(value.subarray(0, keep));
          streamMeta.bytes = MAX_HTML_BYTES;
        }
        streamMeta.truncated = true;
        await reader.cancel().catch(() => {});
        controller.close();
        return;
      }

      streamMeta.bytes += value.byteLength;
      controller.enqueue(value);
    },
    cancel() {
      return reader.cancel().catch(() => {});
    },
  });

  return { stream, charset };
}

/**
 * Analyse le flux HTML avec HTMLRewriter (sans regex sur la page entière).
 */
async function parseHtml(response, finalUrl, xRobotsTag) {
  const streamMeta = { bytes: 0, truncated: false };
  const { stream, charset } = await prepareHtmlStream(response, streamMeta);

  const state = {
    lang: null,
    baseHrefRaw: null,
    inBody: false,
    skipTextDepth: 0,
    titleCount: 0,
    firstTitle: "",
    activeTitle: null,
    description: null,
    viewport: null,
    canonicalRaw: null,
    robotsMetaList: [],
    generator: null,
    generatorHint: null,
    og: { title: null, description: null, imageRaw: null },
    faviconRaw: null,
    faviconPriority: 0,
    h1: [],
    activeH1: null,
    headingLevels: [],
    textLength: 0,
    lastCharWasSpace: true,
    visibleTail: "",
    phone: false,
    email: false,
    form: false,
    images: { total: 0, missingAlt: 0, withoutDimensions: 0 },
    links: [],
    linkStack: [],
    buttons: [],
    buttonStack: [],
    fields: [],
    labelStack: [],
    labelForIds: new Set(),
    idTextMap: new Map(),
    idStack: [],
    rawResources: [],
    rawMixedCandidates: [],
    trackers: new Set(),
    consentTool: null,
    hasAppContainer: false,
    hasAppScript: false,
    challengeDetected: false,
    activeScript: null,
  };

  function addVisibleText(rawChunk) {
    if (!rawChunk) return;
    const decoded = decodeHtmlEntities(rawChunk);
    for (let i = 0; i < decoded.length; i++) {
      const ch = decoded[i];
      if (/\s/.test(ch)) {
        if (!state.lastCharWasSpace && state.textLength > 0) {
          state.textLength += 1;
          state.lastCharWasSpace = true;
        }
      } else {
        state.textLength += 1;
        state.lastCharWasSpace = false;
      }
    }

    // Fenêtre glissante pour repérer un téléphone ou e-mail même découpé entre deux morceaux.
    const windowText = state.visibleTail + decoded;
    if (!state.phone && FRENCH_PHONE_RE.test(windowText)) {
      state.phone = true;
    }
    if (!state.email && EMAIL_RE.test(windowText)) {
      state.email = true;
    }
    state.visibleTail = windowText.slice(-48);
  }

  function recordChildImgAlt(alt) {
    const cleaned = cleanText(alt);
    if (!cleaned) return;
    for (const link of state.linkStack) {
      if (!link.imgAlt) link.imgAlt = cleaned;
    }
    for (const btn of state.buttonStack) {
      if (!btn.imgAlt) btn.imgAlt = cleaned;
    }
    for (const lbl of state.labelStack) {
      lbl.hasContent = true;
    }
    if (state.activeH1 && !state.activeH1.imgAlt) {
      state.activeH1.imgAlt = cleaned;
    }
  }

  function handleElement(el) {
    const tag = el.tagName;
    const canHaveEndTag = !VOID_TAGS.has(tag);
    const endCallbacks = [];

    // 1. Attributs transverses (id, marqueurs SPA / anti-robot / consentement).
    const id = (el.getAttribute("id") || "").trim();
    if (id) {
      const lowerId = id.toLowerCase();
      if (SPA_CONTAINER_IDS.has(lowerId)) state.hasAppContainer = true;
      if (CHALLENGE_IDS.has(lowerId)) state.challengeDetected = true;
      if (!state.consentTool && CONSENT_ID_MAP.has(lowerId)) {
        state.consentTool = CONSENT_ID_MAP.get(lowerId);
      }

      if (state.idTextMap.size < MAX_ID_TEXTS) {
        const directLabel = cleanText(el.getAttribute("aria-label"));
        if (!canHaveEndTag) {
          if (directLabel && !state.idTextMap.has(id)) {
            state.idTextMap.set(id, cut300(directLabel));
          }
        } else {
          const idEntry = { id, text: directLabel };
          state.idStack.push(idEntry);
          endCallbacks.push(() => {
            const idx = state.idStack.lastIndexOf(idEntry);
            if (idx !== -1) state.idStack.splice(idx, 1);
            const cleaned = cleanText(idEntry.text);
            if (cleaned && !state.idTextMap.has(id)) {
              state.idTextMap.set(id, cut300(cleaned));
            }
          });
        }
      }
    }

    if (
      tag === "app-root" ||
      el.hasAttribute("data-reactroot") ||
      el.hasAttribute("ng-app") ||
      el.hasAttribute("data-v-app")
    ) {
      state.hasAppContainer = true;
    }

    // 2. Balises dont le contenu texte n'est pas visible.
    if (SKIP_TEXT_TAGS.has(tag)) {
      state.skipTextDepth += 1;
      endCallbacks.push(() => {
        state.skipTextDepth = Math.max(0, state.skipTextDepth - 1);
      });
    }

    // 3. Traitement spécifique par balise.
    switch (tag) {
      case "html": {
        if (!state.lang) {
          const lang = cleanText(el.getAttribute("lang"));
          if (lang) state.lang = cut300(lang);
        }
        break;
      }

      case "base": {
        if (!state.baseHrefRaw) {
          const href = (el.getAttribute("href") || "").trim();
          if (href) state.baseHrefRaw = href;
        }
        break;
      }

      case "body": {
        state.inBody = true;
        // Protège contre un <head> mal fermé qui bloquerait le comptage du texte visible.
        state.skipTextDepth = 0;
        break;
      }

      case "title": {
        if (!state.inBody) {
          state.titleCount += 1;
          const isFirst = state.titleCount === 1;
          const entry = { isFirst, text: "" };
          state.activeTitle = entry;
          endCallbacks.push(() => {
            if (entry.isFirst) state.firstTitle = cleanText(entry.text);
            if (state.activeTitle === entry) state.activeTitle = null;
          });
        }
        break;
      }

      case "meta": {
        const name = (el.getAttribute("name") || "").trim().toLowerCase();
        const prop = (el.getAttribute("property") || "").trim().toLowerCase();
        const content = cleanText(el.getAttribute("content"));
        if (!content) break;

        if (name === "description" && !state.description) {
          state.description = cut300(content);
        } else if (name === "viewport" && !state.viewport) {
          state.viewport = cut300(content);
        } else if (name === "robots" || name === "googlebot") {
          state.robotsMetaList.push(content);
        } else if (name === "generator" && !state.generator) {
          state.generator = cut300(content);
        }

        const ogKey = prop || name;
        if (ogKey === "og:title" && !state.og.title) {
          state.og.title = cut300(content);
        } else if (ogKey === "og:description" && !state.og.description) {
          state.og.description = cut300(content);
        } else if (ogKey === "og:image" && !state.og.imageRaw) {
          state.og.imageRaw = (el.getAttribute("content") || "").trim();
        }
        break;
      }

      case "link": {
        const rels = (el.getAttribute("rel") || "").toLowerCase().split(/\s+/).filter(Boolean);
        const href = (el.getAttribute("href") || "").trim();
        if (!href) break;

        checkUrlPatterns(href, state);

        if (rels.includes("canonical") && !state.canonicalRaw) {
          state.canonicalRaw = href;
        }
        if (rels.includes("icon")) {
          if (state.faviconPriority < 2) {
            state.faviconRaw = href;
            state.faviconPriority = 2;
          }
        } else if (rels.includes("apple-touch-icon") && state.faviconPriority < 1) {
          state.faviconRaw = href;
          state.faviconPriority = 1;
        }
        if (rels.includes("stylesheet")) {
          state.rawResources.push({ raw: href, type: "style" });
          state.rawMixedCandidates.push(href);
        } else if (rels.includes("preload") || rels.includes("modulepreload")) {
          state.rawMixedCandidates.push(href);
        }
        break;
      }

      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6": {
        const level = Number(tag[1]);
        if (state.headingLevels.length < MAX_HEADING_LEVELS) {
          state.headingLevels.push(level);
        }
        if (level === 1 && state.h1.length < MAX_H1_COUNT) {
          const entry = { text: "", imgAlt: "" };
          state.activeH1 = entry;
          endCallbacks.push(() => {
            const text = cleanText(entry.text) || entry.imgAlt;
            if (text) state.h1.push(cut300(text));
            if (state.activeH1 === entry) state.activeH1 = null;
          });
        }
        break;
      }

      case "img": {
        state.images.total += 1;
        // alt="" est valide (image décorative) : seul l'attribut absent compte.
        if (!el.hasAttribute("alt")) {
          state.images.missingAlt += 1;
        } else {
          recordChildImgAlt(el.getAttribute("alt"));
        }

        const width = el.getAttribute("width");
        const height = el.getAttribute("height");
        if (!hasDimensionAttr(width) || !hasDimensionAttr(height)) {
          state.images.withoutDimensions += 1;
        }

        const src = (el.getAttribute("src") || "").trim();
        const srcset = (el.getAttribute("srcset") || "").trim();
        const srcsetUrls = parseSrcsetUrls(srcset);

        if (src && !isIgnoredScheme(src)) {
          state.rawResources.push({ raw: src, type: "image" });
          state.rawMixedCandidates.push(src);
          checkUrlPatterns(src, state);
        } else if (srcsetUrls.length > 0) {
          state.rawResources.push({ raw: srcsetUrls[0], type: "image" });
        }

        for (const u of srcsetUrls) {
          state.rawMixedCandidates.push(u);
        }
        break;
      }

      case "source": {
        const src = (el.getAttribute("src") || "").trim();
        const srcset = (el.getAttribute("srcset") || "").trim();
        if (src && !isIgnoredScheme(src)) {
          state.rawMixedCandidates.push(src);
        }
        for (const u of parseSrcsetUrls(srcset)) {
          state.rawMixedCandidates.push(u);
        }
        break;
      }

      case "a": {
        if (!el.hasAttribute("href")) break;
        const rawHref = (el.getAttribute("href") || "").trim();
        const lowerHref = rawHref.toLowerCase();

        if (lowerHref.startsWith("tel:")) {
          const digits = rawHref.replace(/\D/g, "");
          if (digits.length >= 4) state.phone = true;
        } else if (lowerHref.startsWith("mailto:") && rawHref.includes("@")) {
          state.email = true;
        }

        const entry = {
          rawHref,
          text: "",
          ariaLabel: cleanText(el.getAttribute("aria-label")),
          labelledBy: (el.getAttribute("aria-labelledby") || "").trim(),
          title: cleanText(el.getAttribute("title")),
          imgAlt: "",
        };
        state.links.push(entry);
        state.linkStack.push(entry);
        endCallbacks.push(() => {
          const idx = state.linkStack.lastIndexOf(entry);
          if (idx !== -1) state.linkStack.splice(idx, 1);
        });
        break;
      }

      case "button": {
        const entry = {
          text: "",
          ariaLabel: cleanText(el.getAttribute("aria-label")),
          labelledBy: (el.getAttribute("aria-labelledby") || "").trim(),
          title: cleanText(el.getAttribute("title")),
          imgAlt: "",
        };
        state.buttons.push(entry);
        state.buttonStack.push(entry);
        endCallbacks.push(() => {
          const idx = state.buttonStack.lastIndexOf(entry);
          if (idx !== -1) state.buttonStack.splice(idx, 1);
        });
        break;
      }

      case "label": {
        const entry = {
          forId: (el.getAttribute("for") || "").trim(),
          hasContent: Boolean(cleanText(el.getAttribute("aria-label"))),
        };
        state.labelStack.push(entry);
        endCallbacks.push(() => {
          const idx = state.labelStack.lastIndexOf(entry);
          if (idx !== -1) state.labelStack.splice(idx, 1);
          if (entry.forId && entry.hasContent) {
            state.labelForIds.add(entry.forId);
          }
        });
        break;
      }

      case "input":
      case "textarea":
      case "select": {
        // Une zone de texte signale un formulaire de contact ; une barre de recherche, non.
        if (tag === "textarea") state.form = true;
        if (tag === "input") {
          const type = (el.getAttribute("type") || "text").trim().toLowerCase();
          if (NON_FIELD_INPUT_TYPES.has(type)) break;
        }

        const hasDirectLabel = Boolean(
          cleanText(el.getAttribute("aria-label")) || cleanText(el.getAttribute("title")),
        );
        const labelledBy = (el.getAttribute("aria-labelledby") || "").trim();
        const wrappingLabel = state.labelStack[state.labelStack.length - 1] || null;
        state.fields.push({ id, hasDirectLabel, labelledBy, wrappingLabel });
        break;
      }

      case "script": {
        const src = (el.getAttribute("src") || "").trim();
        const type = (el.getAttribute("type") || "").trim().toLowerCase();
        if (src && !isIgnoredScheme(src)) {
          state.rawResources.push({ raw: src, type: "script" });
          state.rawMixedCandidates.push(src);
          checkUrlPatterns(src, state);
          state.hasAppScript = true;
        }
        if (type === "module") {
          state.hasAppScript = true;
        }
        const scriptEntry = {
          scanned: 0,
          tail: "",
          isExecutable: !type || type === "module" || type.includes("javascript"),
        };
        state.activeScript = scriptEntry;
        endCallbacks.push(() => {
          if (state.activeScript === scriptEntry) state.activeScript = null;
        });
        break;
      }

      case "iframe":
      case "video":
      case "audio":
      case "embed":
      case "object": {
        const attrs =
          tag === "object" ? ["data"] : tag === "video" ? ["src", "poster"] : ["src"];
        for (const attr of attrs) {
          const val = (el.getAttribute(attr) || "").trim();
          if (val && !isIgnoredScheme(val)) {
            state.rawMixedCandidates.push(val);
            checkUrlPatterns(val, state);
          }
        }
        break;
      }
    }

    if (canHaveEndTag && endCallbacks.length > 0) {
      try {
        el.onEndTag(() => {
          for (const cb of endCallbacks) cb();
        });
      } catch {
        // Balise auto-fermante en contenu étranger (SVG/MathML) : on ignore onEndTag.
      }
    }
  }

  function handleDocumentText(rawText) {
    if (!rawText) return;

    if (state.activeTitle && state.activeTitle.isFirst && state.activeTitle.text.length < 1000) {
      state.activeTitle.text += rawText;
    }

    if (state.activeScript && state.activeScript.isExecutable) {
      const s = state.activeScript;
      if (s.scanned < MAX_INLINE_SCRIPT_SCAN) {
        const remaining = MAX_INLINE_SCRIPT_SCAN - s.scanned;
        const piece = rawText.length > remaining ? rawText.slice(0, remaining) : rawText;
        s.scanned += piece.length;
        if (s.scanned > 50) state.hasAppScript = true;
        const combined = s.tail + piece;
        checkInlineScriptPatterns(combined, state);
        s.tail = combined.slice(-120);
      }
    }

    if (state.skipTextDepth > 0) return;

    addVisibleText(rawText);

    if (state.activeH1 && state.activeH1.text.length < 1000) {
      state.activeH1.text += rawText;
    }
    for (const link of state.linkStack) {
      if (link.text.length < 600) link.text += rawText;
    }
    for (const btn of state.buttonStack) {
      if (btn.text.length < 400) btn.text += rawText;
    }
    for (const entry of state.idStack) {
      if (entry.text.length < 400) entry.text += rawText;
    }
    if (state.labelStack.length > 0 && cleanText(rawText)) {
      for (const lbl of state.labelStack) lbl.hasContent = true;
    }
  }

  const rewriter = new HTMLRewriter()
    .on("*", {
      element(el) {
        handleElement(el);
      },
    })
    .onDocument({
      text(chunk) {
        handleDocumentText(chunk.text);
      },
    });

  const htmlRes = new Response(stream, {
    headers: { "content-type": `text/html; charset=${charset}` },
  });
  const transformed = rewriter.transform(htmlRes);

  if (transformed.body) {
    const outReader = transformed.body.getReader();
    while (true) {
      const { done } = await outReader.read();
      if (done) break;
    }
  }

  // Finalise les balises éventuellement non fermées.
  if (state.activeTitle && state.activeTitle.isFirst && !state.firstTitle) {
    state.firstTitle = cleanText(state.activeTitle.text);
  }
  if (state.activeH1) {
    const text = cleanText(state.activeH1.text) || state.activeH1.imgAlt;
    if (text) state.h1.push(cut300(text));
  }
  for (const entry of state.idStack) {
    const cleaned = cleanText(entry.text);
    if (cleaned && !state.idTextMap.has(entry.id)) {
      state.idTextMap.set(entry.id, cut300(cleaned));
    }
  }
  for (const lbl of state.labelStack) {
    if (lbl.forId && lbl.hasContent) {
      state.labelForIds.add(lbl.forId);
    }
  }

  // Supprime l'éventuel espace de fin compté dans textLength.
  if (state.lastCharWasSpace && state.textLength > 0) {
    state.textLength -= 1;
  }

  // Détection d'une page anti-robot dans le HTML.
  const lowerTitle = state.firstTitle.toLowerCase();
  const isChallengeTitle =
    state.textLength < 1000 && CHALLENGE_TITLES.some((t) => lowerTitle.includes(t));
  if (state.challengeDetected || isChallengeTitle) {
    throw new AuditError("REFUSED");
  }

  // Résout <base href> par rapport à finalUrl.
  let baseUrl = finalUrl;
  if (state.baseHrefRaw) {
    try {
      const parsedBase = new URL(state.baseHrefRaw, finalUrl);
      if (parsedBase.protocol === "http:" || parsedBase.protocol === "https:") {
        baseUrl = parsedBase.href;
      }
    } catch {
      // Base invalide : on garde finalUrl.
    }
  }

  function resolveLabelledBy(labelledBy) {
    if (!labelledBy) return "";
    const parts = [];
    for (const id of labelledBy.split(/\s+/)) {
      const text = state.idTextMap.get(id);
      if (text) parts.push(text);
    }
    return parts.join(" ").trim();
  }

  // Liens : noms accessibles + liens légaux / confidentialité / contact.
  let linksWithoutName = 0;
  let legalLink = null;
  let privacyLink = null;
  let contactLink = null;

  for (const link of state.links) {
    const visibleText = cleanText(link.text);
    const accessibleName =
      visibleText ||
      link.ariaLabel ||
      resolveLabelledBy(link.labelledBy) ||
      link.title ||
      link.imgAlt;

    if (!accessibleName) {
      linksWithoutName += 1;
    }

    const lowerHref = link.rawHref.toLowerCase();
    const isMailtoOrTel = lowerHref.startsWith("mailto:") || lowerHref.startsWith("tel:");
    const resolvedHref = isMailtoOrTel
      ? link.rawHref
      : resolveUrl(link.rawHref, baseUrl) || link.rawHref;

    const normText = normalizeForMatch(accessibleName);
    const normHref = normalizeForMatch(safeDecodeUri(link.rawHref));

    if (!legalLink && matchLegalLink(normText, normHref)) {
      legalLink = { text: cut300(accessibleName), href: cut300(resolvedHref) };
    }
    if (!privacyLink && matchPrivacyLink(normText, normHref)) {
      privacyLink = { text: cut300(accessibleName), href: cut300(resolvedHref) };
    }
    if (!contactLink && matchContactLink(normText, normHref, isMailtoOrTel)) {
      contactLink = { text: cut300(accessibleName), href: cut300(resolvedHref) };
    }
  }

  // Boutons : noms accessibles.
  let buttonsWithoutName = 0;
  for (const btn of state.buttons) {
    const accessibleName =
      cleanText(btn.text) ||
      btn.ariaLabel ||
      resolveLabelledBy(btn.labelledBy) ||
      btn.title ||
      btn.imgAlt;
    if (!accessibleName) {
      buttonsWithoutName += 1;
    }
  }

  // Champs de formulaire : label englobant, label for, aria-label, aria-labelledby ou title.
  let fieldsWithoutLabel = 0;
  for (const field of state.fields) {
    const hasLabel =
      field.hasDirectLabel ||
      Boolean(resolveLabelledBy(field.labelledBy)) ||
      Boolean(field.wrappingLabel && field.wrappingLabel.hasContent) ||
      Boolean(field.id && state.labelForIds.has(field.id));
    if (!hasLabel) {
      fieldsWithoutLabel += 1;
    }
  }

  // Contenu mixte : ressources http:// dans une page https://.
  const isHttpsPage = finalUrl.startsWith("https:");
  const mixedSet = new Set();
  if (isHttpsPage) {
    for (const raw of state.rawMixedCandidates) {
      const resolved = resolveUrl(raw, baseUrl);
      if (resolved && resolved.startsWith("http://")) {
        mixedSet.add(resolved);
      }
    }
  }

  // Déduplication des ressources à mesurer.
  const resourceMap = new Map();
  for (const item of state.rawResources) {
    const resolved = resolveUrl(item.raw, baseUrl);
    if (resolved && !resourceMap.has(resolved)) {
      resourceMap.set(resolved, { url: resolved, type: item.type });
    }
  }

  // Combine meta robots et X-Robots-Tag si présent.
  if (xRobotsTag && xRobotsTag.trim()) {
    state.robotsMetaList.push(xRobotsTag.trim());
  }
  const robotsMeta =
    state.robotsMetaList.length > 0 ? cut300(state.robotsMetaList.join(", ")) : null;

  const canonical = state.canonicalRaw
    ? cut300(resolveUrl(state.canonicalRaw, baseUrl) || state.canonicalRaw)
    : null;

  let favicon = null;
  if (state.faviconRaw) {
    favicon = state.faviconRaw.toLowerCase().startsWith("data:")
      ? cut300(state.faviconRaw)
      : cut300(resolveUrl(state.faviconRaw, baseUrl) || state.faviconRaw);
  }

  const ogImage = state.og.imageRaw
    ? cut300(resolveUrl(state.og.imageRaw, baseUrl) || state.og.imageRaw)
    : null;

  const jsRendered =
    state.hasAppContainer &&
    state.hasAppScript &&
    (state.textLength < 50 || (state.textLength < 150 && state.headingLevels.length === 0));

  const htmlFacts = {
    bytes: streamMeta.bytes,
    truncated: streamMeta.truncated,
    lang: state.lang,
    title: state.firstTitle ? cut300(state.firstTitle) : null,
    titleCount: state.titleCount,
    description: state.description,
    viewport: state.viewport,
    canonical,
    robotsMeta,
    h1: state.h1,
    headingLevels: state.headingLevels,
    og: {
      title: state.og.title,
      description: state.og.description,
      image: ogImage,
    },
    favicon,
    textLength: state.textLength,
    images: state.images,
    links: { total: state.links.length, withoutName: linksWithoutName },
    buttons: { total: state.buttons.length, withoutName: buttonsWithoutName },
    fields: { total: state.fields.length, withoutLabel: fieldsWithoutLabel },
    mixedContent: mixedSet.size,
    legalLink,
    privacyLink,
    contactLink,
    phone: state.phone,
    email: state.email,
    form: state.form,
    trackers: Array.from(state.trackers),
    consentTool: state.consentTool,
    generator: state.generator || state.generatorHint || null,
    jsRendered,
  };

  return {
    htmlFacts,
    uniqueResources: Array.from(resourceMap.values()),
  };
}

/**
 * Teste si http://<hôte>/ redirige vers https://.
 */
async function checkHttpRedirectsToHttps(requestedUrl, finalUrl, context) {
  if (!finalUrl.startsWith("https://")) {
    return false;
  }

  const finalParsed = new URL(finalUrl);
  const reqParsed = new URL(requestedUrl);
  if (reqParsed.protocol === "http:" && reqParsed.host === finalParsed.host) {
    return true;
  }

  let currentUrl = `http://${finalParsed.host}/`;
  const visited = new Set([currentUrl]);

  for (let hop = 0; hop <= MAX_AUX_REDIRECTS; hop++) {
    const attempt = await guardedFetch(currentUrl, {
      fetchFn: context.fetchFn,
      budget: context.budget,
      now: context.now,
      timeoutMs: context.resourceTimeoutMs,
      method: "GET",
    });

    if (!attempt.ok) return null;

    const { response, clearTimer } = attempt;
    const status = response.status;
    const location = response.headers.get("location");
    await cancelBody(response);
    clearTimer();

    if (REDIRECT_STATUSES.has(status) && location) {
      let nextUrl;
      try {
        nextUrl = new URL(location, currentUrl).href;
      } catch {
        return false;
      }
      if (nextUrl.startsWith("https://")) {
        return true;
      }
      if (visited.has(nextUrl)) return false;
      visited.add(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    if (status >= 200 && status < 400) {
      return false;
    }
    return null;
  }

  return false;
}

/**
 * Suit jusqu'à MAX_AUX_REDIRECTS redirections pour une ressource auxiliaire.
 */
async function fetchAuxWithRedirects(url, method, context) {
  let currentUrl = url;
  const visited = new Set([currentUrl]);

  for (let hop = 0; hop <= MAX_AUX_REDIRECTS; hop++) {
    const attempt = await guardedFetch(currentUrl, {
      fetchFn: context.fetchFn,
      budget: context.budget,
      now: context.now,
      timeoutMs: context.resourceTimeoutMs,
      method,
    });

    if (!attempt.ok) return null;

    const { response, clearTimer } = attempt;
    const status = response.status;
    const location = response.headers.get("location");

    if (REDIRECT_STATUSES.has(status) && location) {
      await cancelBody(response);
      clearTimer();
      let nextUrl;
      try {
        nextUrl = new URL(location, currentUrl).href;
      } catch {
        return null;
      }
      if (visited.has(nextUrl)) return null;
      visited.add(nextUrl);
      currentUrl = nextUrl;
      continue;
    }

    return { response, clearTimer, finalUrl: currentUrl };
  }

  return null;
}

async function readTextCapped(response, maxBytes) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      if (total + value.byteLength > maxBytes) {
        const keep = maxBytes - total;
        if (keep > 0) chunks.push(value.subarray(0, keep));
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } catch {
    await reader.cancel().catch(() => {});
  }

  return new TextDecoder("utf-8", { fatal: false }).decode(concatUint8Arrays(chunks));
}

function parseRobotsTxt(text, origin) {
  const groups = [];
  let currentAgents = [];
  let currentRules = [];
  let sawRuleInGroup = false;
  const sitemaps = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;

    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();

    if (key === "sitemap" && val) {
      const resolved = resolveUrl(val, origin);
      if (resolved) sitemaps.push(resolved);
      continue;
    }

    if (key === "user-agent") {
      if (sawRuleInGroup) {
        groups.push({ agents: currentAgents, rules: currentRules });
        currentAgents = [];
        currentRules = [];
        sawRuleInGroup = false;
      }
      currentAgents.push(val.toLowerCase());
    } else if (key === "disallow" || key === "allow") {
      sawRuleInGroup = true;
      currentRules.push({ type: key, path: val });
    }
  }

  if (currentAgents.length > 0) {
    groups.push({ agents: currentAgents, rules: currentRules });
  }

  function groupBlocksRoot(matchingGroups) {
    let blocks = false;
    let allows = false;
    for (const g of matchingGroups) {
      for (const r of g.rules) {
        if (r.type === "disallow" && r.path === "/") blocks = true;
        if (r.type === "allow" && (r.path === "/" || r.path === "/$")) allows = true;
      }
    }
    return blocks && !allows;
  }

  const googleGroups = groups.filter((g) => g.agents.includes("googlebot"));
  const starGroups = groups.filter((g) => g.agents.includes("*"));
  const robotsBlocksAll =
    googleGroups.length > 0 ? groupBlocksRoot(googleGroups) : groupBlocksRoot(starGroups);

  return { robotsBlocksAll, sitemaps };
}

async function checkSitemapUrl(url, context) {
  let result = await fetchAuxWithRedirects(url, "HEAD", context);
  if (!result) return null;

  let status = result.response.status;
  let contentType = result.response.headers.get("content-type") || "";
  await cancelBody(result.response);
  result.clearTimer();

  if (status === 405) {
    result = await fetchAuxWithRedirects(url, "GET", context);
    if (!result) return null;
    status = result.response.status;
    contentType = result.response.headers.get("content-type") || "";
    await cancelBody(result.response);
    result.clearTimer();
  }

  if (status >= 200 && status < 300) {
    return !isHtmlContentType(contentType);
  }
  if (status === 404 || status === 410) {
    return false;
  }
  return null;
}

async function checkRobotsAndSitemap(finalUrl, context) {
  const origin = new URL(finalUrl).origin;
  const robotsUrl = `${origin}/robots.txt`;

  let robotsTxt = null;
  let robotsBlocksAll = null;
  let declaredSitemaps = [];

  const robotsRes = await fetchAuxWithRedirects(robotsUrl, "GET", context);
  if (robotsRes) {
    const { response, clearTimer } = robotsRes;
    const status = response.status;
    const ct = response.headers.get("content-type") || "";

    if (status >= 200 && status < 300 && !isHtmlContentType(ct)) {
      const bodyText = await readTextCapped(response, MAX_ROBOTS_BYTES);
      clearTimer();
      robotsTxt = true;
      const parsed = parseRobotsTxt(bodyText, origin);
      robotsBlocksAll = parsed.robotsBlocksAll;
      declaredSitemaps = parsed.sitemaps;
    } else if (status === 404 || status === 410 || (status >= 200 && status < 300 && isHtmlContentType(ct))) {
      await cancelBody(response);
      clearTimer();
      robotsTxt = false;
      robotsBlocksAll = false;
    } else {
      await cancelBody(response);
      clearTimer();
    }
  }

  const defaultSitemap = `${origin}/sitemap.xml`;
  let sitemap = null;

  if (declaredSitemaps.length > 0) {
    sitemap = await checkSitemapUrl(declaredSitemaps[0], context);
    if (sitemap === false && declaredSitemaps[0] !== defaultSitemap) {
      sitemap = await checkSitemapUrl(defaultSitemap, context);
    }
  } else {
    sitemap = await checkSitemapUrl(defaultSitemap, context);
  }

  return { robotsTxt, robotsBlocksAll, sitemap };
}

/**
 * Exécute une fonction sur une liste d'éléments avec un maximum de `limit` appels simultanés.
 */
async function runWithConcurrency(items, limit, workerFn) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const idx = nextIndex;
      nextIndex += 1;
      results[idx] = await workerFn(items[idx], idx);
    }
  }

  const workers = [];
  const count = Math.min(limit, items.length);
  for (let i = 0; i < count; i++) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}

async function measureSingleResource(resource, context) {
  const result = await fetchAuxWithRedirects(resource.url, "HEAD", context);
  if (!result) {
    return { url: cut300(resource.url), type: resource.type, bytes: null };
  }

  const { response, clearTimer } = result;
  const status = response.status;
  const cl = (response.headers.get("content-length") || "").trim();
  await cancelBody(response);
  clearTimer();

  let bytes = null;
  if (status >= 200 && status < 300 && /^\d+$/.test(cl)) {
    bytes = Number(cl);
  }

  return { url: cut300(resource.url), type: resource.type, bytes };
}

/** Garde une place aux images : ce sont elles qui pèsent le plus souvent. */
function pickResources(resources) {
  const images = resources.filter((item) => item.type === "image");
  const others = resources.filter((item) => item.type !== "image");
  const keptImages = Math.max(MAX_MEASURED_IMAGES, MAX_RESOURCES - others.length);
  return [...images.slice(0, keptImages), ...others].slice(0, MAX_RESOURCES);
}

async function measureResources(uniqueResources, context) {
  const found = uniqueResources.length;
  const toMeasure = pickResources(uniqueResources);
  const items = await runWithConcurrency(toMeasure, MAX_CONCURRENCY, (res) =>
    measureSingleResource(res, context),
  );

  let measured = 0;
  let totalBytes = 0;
  for (const item of items) {
    if (item.bytes !== null) {
      measured += 1;
      totalBytes += item.bytes;
    }
  }

  return { found, measured, totalBytes, items };
}

/**
 * Collecte tous les faits de la page d'accueil d'un site.
 * @param {string} input
 * @param {{
 *   fetch?: typeof fetch,
 *   now?: () => number,
 *   pageTimeoutMs?: number,
 *   resourceTimeoutMs?: number,
 *   totalTimeoutMs?: number,
 * }} [options]
 */
export async function collect(input, options = {}) {
  const fetchFn = options.fetch ?? globalThis.fetch;
  const now = options.now ?? (() => Date.now());
  const pageTimeoutMs = options.pageTimeoutMs ?? DEFAULT_PAGE_TIMEOUT_MS;
  const resourceTimeoutMs = options.resourceTimeoutMs ?? DEFAULT_RESOURCE_TIMEOUT_MS;
  const totalTimeoutMs = options.totalTimeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;

  const budget = createBudget(now, totalTimeoutMs);
  const context = { fetchFn, budget, now, pageTimeoutMs, resourceTimeoutMs };

  const page = await fetchMainPage(input, context);
  const headersFacts = extractHeadersFacts(page.response.headers, page.finalUrl);
  const xRobotsTag = page.response.headers.get("x-robots-tag");

  let parsed;
  try {
    parsed = await parseHtml(page.response, page.finalUrl, xRobotsTag);
  } catch (err) {
    if (err instanceof AuditError) throw err;
    if (isAbortError(err, page.signal)) {
      throw new AuditError("TIMEOUT");
    }
    throw new AuditError("UNREACHABLE");
  } finally {
    page.clearTimer();
  }

  // Vérifications annexes avant les 25 ressources pour garder de la marge dans les 40 sous-requêtes.
  const [httpRedirectsToHttps, robotsInfo] = await Promise.all([
    checkHttpRedirectsToHttps(page.requestedUrl, page.finalUrl, context),
    checkRobotsAndSitemap(page.finalUrl, context),
  ]);

  const resources = await measureResources(parsed.uniqueResources, context);

  return {
    requestedUrl: page.requestedUrl,
    finalUrl: page.finalUrl,
    fetchedAt: new Date(now()).toISOString(),
    status: page.status,
    redirects: page.redirects,
    responseMs: page.responseMs,
    httpRedirectsToHttps,
    headers: headersFacts,
    html: parsed.htmlFacts,
    resources,
    robotsTxt: robotsInfo.robotsTxt,
    robotsBlocksAll: robotsInfo.robotsBlocksAll,
    sitemap: robotsInfo.sitemap,
  };
}
