// Route HTTP Cloudflare Pages Functions : GET /api/audit?url=<adresse>[&lang=fr|en]
// Gère la protection cross-site, la validation, la limite par IP, le cache par langue et les erreurs.

import { checkUrl, hasExplicitProtocol } from "../../lib/guard.js";
import { collect as defaultCollect, AuditError } from "../../lib/collect.js";
import { buildReport as defaultBuildReport } from "../../lib/report.js";
import {
  extractClientIp,
  checkRateLimit,
  getCachedReport,
  putCachedReport,
} from "../../lib/limits.js";

const SUPPORTED_LANGS = new Set(["fr", "en"]);

const ERRORS = {
  fr: {
    INVALID_URL: {
      status: 400,
      message:
        "Cette adresse n'est pas valide. Vérifiez-la et essayez à nouveau (par exemple : votre-site.fr).",
    },
    BLOCKED_HOST: {
      status: 400,
      message:
        "Cette adresse ne peut pas être analysée (adresse privée, adresse IP ou port non autorisé).",
    },
    FORBIDDEN: {
      status: 403,
      message: "Cette requête n'est pas autorisée depuis un site externe.",
    },
    RATE_LIMITED: {
      status: 429,
      message:
        "Vous avez atteint la limite de 10 analyses en 10 minutes. Réessayez dans quelques minutes.",
    },
    UNREACHABLE: {
      status: 502,
      message:
        "Impossible de joindre ce site. Vérifiez l'adresse ou réessayez un peu plus tard.",
    },
    TIMEOUT: {
      status: 504,
      message: "Le site a mis trop de temps à répondre. Réessayez dans un instant.",
    },
    REFUSED: {
      status: 502,
      message:
        "Ce site bloque l'analyse automatique ou demande une vérification de sécurité.",
    },
    HTTP_ERROR: {
      status: 502,
      message:
        "Ce site a renvoyé une erreur et sa page d'accueil n'a pas pu être lue.",
    },
    NOT_HTML: {
      status: 422,
      message: "Cette adresse ne renvoie pas une page web (HTML).",
    },
    TOO_MANY_REDIRECTS: {
      status: 502,
      message: "Cette adresse provoque trop de redirections successives.",
    },
    INTERNAL_ERROR: {
      status: 500,
      message: "Une erreur inattendue est survenue lors de l'analyse. Réessayez dans un instant.",
    },
  },
  en: {
    INVALID_URL: {
      status: 400,
      message:
        "This address is not valid. Check it and try again (for example: your-site.com).",
    },
    BLOCKED_HOST: {
      status: 400,
      message:
        "This address cannot be audited (private address, IP address, or disallowed port).",
    },
    FORBIDDEN: {
      status: 403,
      message: "This request is not allowed from an external site.",
    },
    RATE_LIMITED: {
      status: 429,
      message:
        "You have reached the limit of 10 audits per 10 minutes. Try again in a few minutes.",
    },
    UNREACHABLE: {
      status: 502,
      message:
        "Could not reach this website. Check the address or try again later.",
    },
    TIMEOUT: {
      status: 504,
      message: "The website took too long to respond. Try again in a moment.",
    },
    REFUSED: {
      status: 502,
      message:
        "This website blocks automated checks or requires a security challenge.",
    },
    HTTP_ERROR: {
      status: 502,
      message:
        "This website returned an error and its homepage could not be read.",
    },
    NOT_HTML: {
      status: 422,
      message: "This address does not return a web page (HTML).",
    },
    TOO_MANY_REDIRECTS: {
      status: 502,
      message: "This address causes too many redirects.",
    },
    INTERNAL_ERROR: {
      status: 500,
      message: "An unexpected error occurred during the audit. Try again in a moment.",
    },
  },
};

function jsonResponse(body, status, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extraHeaders,
    },
  });
}

function errorResponse(code, lang = "fr", extraHeaders = {}) {
  const table = ERRORS[lang] ?? ERRORS.fr;
  const entry = table[code] ?? table.INTERNAL_ERROR;
  const publicCode = table[code] ? code : "INTERNAL_ERROR";
  return jsonResponse(
    { ok: false, error: { code: publicCode, message: entry.message } },
    entry.status,
    extraHeaders,
  );
}

function isCrossSiteRequest(request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!fetchSite) return false;
  const value = fetchSite.trim().toLowerCase();
  return value !== "same-origin" && value !== "none";
}

function parseLang(rawLang) {
  if (rawLang === null || rawLang === "") return "fr";
  const clean = rawLang.trim().toLowerCase();
  return SUPPORTED_LANGS.has(clean) ? clean : null;
}

/**
 * Traite une requête GET /api/audit?url=...&lang=fr|en
 * Les dépendances (collect, buildReport, cache, fetch, now) sont injectables pour les tests.
 * allowLocal n'est jamais exposé ni accepté dans la route publique.
 * @param {Request} request
 * @param {{
 *   collect?: typeof defaultCollect,
 *   buildReport?: typeof defaultBuildReport,
 *   cache?: Cache | null,
 *   fetch?: typeof fetch,
 *   now?: () => number,
 * }} [deps]
 */
export async function handleAudit(request, deps = {}) {
  if (isCrossSiteRequest(request)) {
    return errorResponse("FORBIDDEN", "fr");
  }

  let reqUrl;
  try {
    reqUrl = new URL(request.url);
  } catch {
    return errorResponse("INVALID_URL", "fr");
  }

  const lang = parseLang(reqUrl.searchParams.get("lang"));
  if (!lang) {
    return errorResponse("INVALID_URL", "fr");
  }

  const rawUrl = reqUrl.searchParams.get("url");
  // On analyse une page d'accueil : la partie "?…" saisie est ignorée (les redirections gardent les leurs).
  const checked = checkUrl(rawUrl, { stripSearch: true, allowLocal: false });
  if (!checked.ok) {
    return errorResponse(checked.code, lang);
  }

  const now = deps.now ?? (() => Date.now());
  const cacheOption = deps.cache !== undefined ? { cache: deps.cache } : {};
  const clientIp = extractClientIp(request);

  const limit = await checkRateLimit(clientIp, { ...cacheOption, now });
  if (!limit.allowed) {
    return errorResponse("RATE_LIMITED", lang, {
      "retry-after": String(limit.retryAfter),
    });
  }

  const cacheKey = `${lang}:${checked.url}`;
  const cached = await getCachedReport(cacheKey, cacheOption);
  if (cached) {
    return jsonResponse({ ok: true, report: cached }, 200);
  }

  const collectFn = deps.collect ?? defaultCollect;
  const buildReportFn = deps.buildReport ?? defaultBuildReport;
  const collectTarget = hasExplicitProtocol(rawUrl)
    ? checked.url
    : checked.url.slice("https://".length);

  let facts;
  try {
    facts = await collectFn(collectTarget, {
      fetch: deps.fetch,
      now,
      allowLocal: false,
      viaCloudflare: true,
    });
  } catch (err) {
    if (err instanceof AuditError && ERRORS.fr[err.code]) {
      return errorResponse(err.code, lang);
    }
    return errorResponse("INTERNAL_ERROR", lang);
  }

  let report;
  try {
    report = buildReportFn(facts, { lang });
  } catch {
    return errorResponse("INTERNAL_ERROR", lang);
  }

  // Un repli https -> http ne doit pas empoisonner la clé de cache https://.
  const fellBackToHttp =
    checked.url.startsWith("https://") &&
    typeof report?.url === "string" &&
    report.url.startsWith("http://");
  const cacheTarget = `${lang}:${fellBackToHttp ? report.url : checked.url}`;
  await putCachedReport(cacheTarget, report, cacheOption);
  return jsonResponse({ ok: true, report }, 200);
}

/**
 * Point d'entrée Cloudflare Pages Functions pour GET /api/audit.
 */
export async function onRequestGet(context) {
  return handleAudit(context.request);
}
