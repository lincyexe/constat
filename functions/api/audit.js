// Route HTTP Cloudflare Pages Functions : GET /api/audit?url=<adresse>
// Gère la protection cross-site, la validation, la limite par IP, le cache et les erreurs.

import { checkUrl, hasExplicitProtocol } from "../../lib/guard.js";
import { collect as defaultCollect, AuditError } from "../../lib/collect.js";
import { buildReport as defaultBuildReport } from "../../lib/report.js";
import {
  extractClientIp,
  checkRateLimit,
  getCachedReport,
  putCachedReport,
} from "../../lib/limits.js";

const ERRORS = {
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

function errorResponse(code, extraHeaders = {}) {
  const entry = ERRORS[code] ?? ERRORS.INTERNAL_ERROR;
  const publicCode = ERRORS[code] ? code : "INTERNAL_ERROR";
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

/**
 * Traite une requête GET /api/audit?url=...
 * Les dépendances (collect, buildReport, cache, fetch, now) sont injectables pour les tests.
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
    return errorResponse("FORBIDDEN");
  }

  let rawUrl;
  try {
    rawUrl = new URL(request.url).searchParams.get("url");
  } catch {
    return errorResponse("INVALID_URL");
  }

  // On analyse une page d'accueil : la partie "?…" saisie est ignorée (les redirections gardent les leurs).
  const checked = checkUrl(rawUrl, { stripSearch: true });
  if (!checked.ok) {
    return errorResponse(checked.code);
  }

  const now = deps.now ?? (() => Date.now());
  const cacheOption = deps.cache !== undefined ? { cache: deps.cache } : {};
  const clientIp = extractClientIp(request);

  const limit = await checkRateLimit(clientIp, { ...cacheOption, now });
  if (!limit.allowed) {
    return errorResponse("RATE_LIMITED", {
      "retry-after": String(limit.retryAfter),
    });
  }

  const cached = await getCachedReport(checked.url, cacheOption);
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
    });
  } catch (err) {
    if (err instanceof AuditError && ERRORS[err.code]) {
      return errorResponse(err.code);
    }
    return errorResponse("INTERNAL_ERROR");
  }

  let report;
  try {
    report = buildReportFn(facts);
  } catch {
    return errorResponse("INTERNAL_ERROR");
  }

  // Un repli https -> http ne doit pas empoisonner la clé de cache https://.
  const fellBackToHttp =
    checked.url.startsWith("https://") &&
    typeof report?.url === "string" &&
    report.url.startsWith("http://");
  const cacheTarget = fellBackToHttp ? report.url : checked.url;
  await putCachedReport(cacheTarget, report, cacheOption);
  return jsonResponse({ ok: true, report }, 200);
}

/**
 * Point d'entrée Cloudflare Pages Functions pour GET /api/audit.
 */
export async function onRequestGet(context) {
  return handleAudit(context.request);
}
