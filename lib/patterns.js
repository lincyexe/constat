// Listes et motifs de détection : traceurs, outils de consentement, pages anti-robot,
// générateurs, entités HTML, téléphone, e-mail et liens réglementaires.
// Temps linéaire O(n) garanti : aucun retour arrière coûteux.

import { decodeHtmlEntities } from "./html.js";

export const SPA_CONTAINER_IDS = new Set([
  "root", "app", "__next", "__nuxt", "___gatsby",
  "svelte", "app-root", "main-app", "vue-app", "react-root",
]);

export const CHALLENGE_IDS = new Set([
  "challenge-running",
  "cf-challenge-running",
  "challenge-form",
  "challenge-error-title",
  "px-captcha",
]);

export const CHALLENGE_TITLES = [
  "just a moment",
  "un instant",
  "attention required! | cloudflare",
  "ddos-guard",
  "pardon our interruption",
  "checking your browser",
  "verify you are human",
  "please verify you are a human",
];

export const CHALLENGE_URL_PATTERNS = [
  "/cdn-cgi/challenge-platform/",
  "geo.captcha-delivery.com",
  "captcha-delivery.com/captcha",
  "datadome.co/captcha",
  "captcha.px-cdn.net",
  "_incapsula_resource",
];

export const TRACKER_URL_RULES = [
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

export const TRACKER_INLINE_RULES = [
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

export const CONSENT_URL_RULES = [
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

export const CONSENT_INLINE_RULES = [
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

export const CONSENT_ID_MAP = new Map([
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

export const GENERATOR_URL_HINTS = [
  { name: "WordPress", patterns: ["/wp-content/", "/wp-includes/"] },
  { name: "Shopify", patterns: ["cdn.shopify.com"] },
  { name: "Wix", patterns: ["static.wixstatic.com"] },
  { name: "Squarespace", patterns: ["static1.squarespace.com"] },
  { name: "Webflow", patterns: ["website-files.com"] },
  { name: "PrestaShop", patterns: ["/modules/ps_", "prestashop"] },
];

export const NAMED_ENTITIES = {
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

function escapeLiteral(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ALL_URL_LITERALS = [
  ...CHALLENGE_URL_PATTERNS,
  ...TRACKER_URL_RULES.flatMap((r) => r.patterns),
  ...CONSENT_URL_RULES.flatMap((r) => r.patterns),
  ...GENERATOR_URL_HINTS.flatMap((r) => r.patterns),
];
const QUICK_URL_RE = new RegExp(ALL_URL_LITERALS.map(escapeLiteral).join("|"), "i");

const QUICK_INLINE_RE =
  /gtag|ga\s*\(|gtm-|googletagmanager|fbq|ttq\.load|_linkedin_partner_id|hotjar|hjid|clarity\.ms|pintrk|snaptr|_paq\.push|axeptio|tarteaucitron|didomi|privacy-center\.org|cookiebot|onetrust|cookielaw\.org|cmplz_|cookieyes|consensu\.org|__tcfapi|orejime|klaro|challenge-platform|captcha-delivery/i;

// Tous les motifs de liens légaux/confidentialité/contact contiennent au moins un de ces radicaux.
export const QUICK_LINK_RE =
  /mention|l[eé]gal|notice|info|impressum|imprint|t[eé]rm|term|aviso|not[ae]|rechtlich|\bagb\b|nutzungsbed|condi|juridisch|voorwaarden|colofon|\btos\b|confidentialit|priv|donn|rgpd|gdpr|datenschutz|datos|dati|dados|riservatezza|gegevens|persoons|contact|kontakt|contatt|contat|touch|trouver|coordonn|[eé]crir|joindr|acc[eè]s|horair|reach|escrib|scriv|fale|ansprech|schreib|estamos|siamo|bereik/i;

export function scanUrlPatterns(rawUrl, state) {
  if (!rawUrl || !QUICK_URL_RE.test(rawUrl)) return;
  const lower = rawUrl.toLowerCase();

  if (!state.challengeDetected) {
    for (const pat of CHALLENGE_URL_PATTERNS) {
      if (lower.includes(pat)) {
        state.challengeDetected = true;
        break;
      }
    }
  }
  for (const rule of TRACKER_URL_RULES) {
    if (!state.trackers.has(rule.name) && rule.patterns.some((p) => lower.includes(p))) {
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
  if (!state.generator && !state.generatorHint) {
    for (const rule of GENERATOR_URL_HINTS) {
      if (rule.patterns.some((p) => lower.includes(p))) {
        state.generatorHint = rule.name;
        break;
      }
    }
  }
}

export function scanInlineScriptPatterns(snippet, state) {
  if (!snippet || !QUICK_INLINE_RE.test(snippet)) return;

  for (const rule of TRACKER_INLINE_RULES) {
    if (!state.trackers.has(rule.name) && rule.re.test(snippet)) {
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
  if (
    !state.challengeDetected &&
    (snippet.includes("/cdn-cgi/challenge-platform/") ||
      snippet.includes("geo.captcha-delivery.com"))
  ) {
    state.challengeDetected = true;
  }
}

export function normalizeForMatch(str) {
  if (!str) return "";
  return decodeHtmlEntities(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const LONG_LINK_TEXT_MAX = 40;

function extractHrefPath(normHref) {
  const schemeEnd = normHref.indexOf("://");
  if (schemeEnd !== -1) {
    const slash = normHref.indexOf("/", schemeEnd + 3);
    return slash === -1 ? "" : normHref.slice(slash);
  }
  if (normHref.startsWith("//")) {
    const slash = normHref.indexOf("/", 2);
    return slash === -1 ? "" : normHref.slice(slash);
  }
  return normHref;
}

const LEGAL_TEXT_RE =
  /\b(?:mentions?[\s_-]*(?:legales?|obligatoires?|reglementaires?)|legal[\s_-]*(?:notice|info|information|terms|mentions?)|avis[\s_-]*legal|notices?[\s_-]*legales?|informations?[\s_-]*legales?|infos?[\s_-]*legales?|impressum|imprint|rechtliche[\s_-]*hinweise|rechtliches|nutzungsbedingungen|terms[\s_-]*(?:of[\s_-]*(?:service|use|sale)|(?:&|and)[\s_-]*conditions?)|user[\s_-]*agreement|aviso[\s_-]*legal|terminos[\s_-]*(?:y[\s_-]*condiciones|de[\s_-]*(?:uso|servicio))|condiciones[\s_-]*(?:de[\s_-]*uso|generales)|not[ae][\s_-]*legal[ei]|informazioni[\s_-]*legali|termini[\s_-]*(?:e[\s_-]*condizioni|di[\s_-]*servizio|d['’\s_-]*uso)|condizioni[\s_-]*(?:d['’\s_-]*uso|generali)|termos[\s_-]*(?:de[\s_-]*(?:uso|servico)|e[\s_-]*condicoes)|informacoes[\s_-]*legais|juridisch(?:e[\s_-]*kennisgeving)?|algemene[\s_-]*voorwaarden|gebruiksvoorwaarden|colofon)\b/;

const LEGAL_EXACT_TEXT = new Set([
  "legal", "terms", "agb", "terminos", "termini", "termos",
]);

const LEGAL_HREF_SEGMENT_RE =
  /(?:^|[/?&=])(?:legal|terms|tos|imprint|impressum|agb|colofon|rechtliches)(?:[/?&#.]|$)/;

function matchLegalHref(hrefPath) {
  return LEGAL_TEXT_RE.test(hrefPath) || LEGAL_HREF_SEGMENT_RE.test(hrefPath);
}

export function matchLegalLink(normText, normHref) {
  const hrefPath = extractHrefPath(normHref);
  if (normText.length > LONG_LINK_TEXT_MAX) {
    return matchLegalHref(hrefPath);
  }
  return (
    LEGAL_EXACT_TEXT.has(normText) ||
    LEGAL_TEXT_RE.test(normText) ||
    matchLegalHref(hrefPath)
  );
}

const PRIVACY_RE =
  /confidentialite|datenschutz|\b(?:vie[\s_-]*privee|donnees[\s_-]*personnelles|(?:protection|gestion|politique)[\s_-]*des[\s_-]*donnees|rgpd|gdpr|privacy(?:beleid|verklaring)?|data[\s_-]*protection|privatsphare|privacidad|proteccion[\s_-]*de[\s_-]*datos|riservatezza|(?:trattamento|protezione)[\s_-]*dei[\s_-]*dati|privacidade|protecao[\s_-]*de[\s_-]*dados|gegevensbescherming|persoonsgegevens)\b/;

export function matchPrivacyLink(normText, normHref) {
  const hrefPath = extractHrefPath(normHref);
  if (normText.length > LONG_LINK_TEXT_MAX) {
    return PRIVACY_RE.test(hrefPath);
  }
  return PRIVACY_RE.test(normText) || PRIVACY_RE.test(hrefPath);
}

const CONTACT_TEXT_RE =
  /\b(?:contact(?:ez|er|o|ar|anos|enos|eer|gegevens)?|kontakt(?:iere|ieren|formular|daten|aufnahme)?|contatt(?:i|o|aci)|contat(?:o|os)|get[\s_-]*in[\s_-]*touch|reach[\s_-]*(?:us|out)|(?:talk|write)[\s_-]*to[\s_-]*us|(?:email|call|find)[\s_-]*us|nous[\s_-]*(?:trouver|ecrire|joindre)|ou[\s_-]*nous[\s_-]*trouver|acces[\s_-]*(?:et[\s_-]*)?horaires?|plan[\s_-]*d['’\s_-]*acces|coordonnees|ansprechpartner|schreib(?:en[\s_-]*sie)?[\s_-]*uns|escrib(?:enos|anos)|donde[\s_-]*estamos|scrivici|dove[\s_-]*siamo|fale[\s_-]*con(?:osco|nosco)|entre[\s_-]*em[\s_-]*contato|neem[\s_-]*contact[\s_-]*op|bereik[\s_-]*ons)\b/;

const CONTACT_EXACT_PLURAL = /^(?:nos\s+)?contacts$/;

const CONTACT_HREF_RE =
  /\b(?:contact(?:ez|er|o|ar|os)?|kontakt|contatt[io]|contatos?|get[\s_-]*in[\s_-]*touch|nous[\s_-]*(?:trouver|ecrire|joindre)|coordonnees|fale[\s_-]*con(?:osco|nosco)|dove[\s_-]*siamo|donde[\s_-]*estamos)\b|(?:^|\/)contacts(?:\/|\.html?|[?#]|$)/;

function matchContactText(normText) {
  return CONTACT_EXACT_PLURAL.test(normText) || CONTACT_TEXT_RE.test(normText);
}

export function matchContactLink(normText, normHref, isMailtoOrTel) {
  if (isMailtoOrTel) {
    return normText.length <= LONG_LINK_TEXT_MAX && matchContactText(normText);
  }
  const hrefPath = extractHrefPath(normHref);
  if (normText.length > LONG_LINK_TEXT_MAX) {
    return CONTACT_HREF_RE.test(hrefPath);
  }
  return matchContactText(normText) || CONTACT_HREF_RE.test(hrefPath);
}

function isEmailLocalChar(c) {
  return (
    (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) ||
    c === 46 || c === 95 || c === 37 || c === 43 || c === 45
  );
}

function isEmailDomainChar(c) {
  return (
    (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) ||
    c === 46 || c === 45
  );
}

function isAsciiLetter(c) {
  return (c >= 97 && c <= 122) || (c >= 65 && c <= 90);
}

/**
 * Détecte une adresse e-mail en cherchant '@' avec indexOf : strictement O(n), sans retour arrière.
 */
export function hasEmailAddress(text) {
  const len = text.length;
  let pos = 0;
  while (pos < len) {
    const at = text.indexOf("@", pos);
    if (at === -1) return false;
    pos = at + 1;
    if (at === 0 || !isEmailLocalChar(text.charCodeAt(at - 1))) continue;

    let end = at + 1;
    let lastDot = -1;
    const limit = Math.min(len, at + 255);
    while (end < limit && isEmailDomainChar(text.charCodeAt(end))) {
      if (text.charCodeAt(end) === 46) lastDot = end;
      end += 1;
    }

    if (lastDot > at + 1 && end - lastDot - 1 >= 2) {
      let validTld = true;
      for (let j = lastDot + 1; j < end; j++) {
        if (!isAsciiLetter(text.charCodeAt(j))) {
          validTld = false;
          break;
        }
      }
      if (validTld) return true;
    }
  }
  return false;
}
