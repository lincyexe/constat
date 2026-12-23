// Lance un Worker Miniflare local (127.0.0.1 uniquement) avec un faux Internet (outboundService).
// Permet de tester HTMLRewriter et la Cache API sans jamais contacter un vrai site.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Miniflare, Response as MfResponse } from "miniflare";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, "../..");

const REPORT_STUB_CODE = `
export function buildReport(facts) {
  return {
    version: 1,
    url: facts.finalUrl,
    host: new URL(facts.finalUrl).hostname,
    analyzedAt: facts.fetchedAt,
    demo: false,
    score: 85,
    verdict: "Rapport de test généré par le remplaçant.",
    capped: null,
    counts: { ok: 1, improve: 0, problem: 0, unknown: 0 },
    categories: [],
    findings: [],
    facts: {
      responseMs: facts.responseMs,
      totalBytes: facts.resources.totalBytes,
      measured: facts.resources.measured,
      found: facts.resources.found,
      redirects: facts.redirects.length,
      generator: facts.html.generator,
      jsRendered: facts.html.jsRendered,
      truncated: facts.html.truncated,
    },
  };
}
`;

const stubReportPlugin = {
  name: "stub-report",
  setup(b) {
    b.onResolve({ filter: /report\.js$/ }, () => ({
      path: "virtual:report-stub",
      namespace: "report-stub",
    }));
    b.onLoad({ filter: /.*/, namespace: "report-stub" }, () => ({
      contents: REPORT_STUB_CODE,
      loader: "js",
    }));
  },
};

/**
 * Réponse sentinelle demandant au Worker de simuler un échec réseau (DNS / TCP / TLS).
 */
export function networkErrorResponse() {
  return new MfResponse(null, {
    status: 599,
    headers: { "x-mock-network-error": "1" },
  });
}

/** Vrai si le collecteur demande seulement la taille d'un fichier. */
export function isWeighing(request) {
  return request.headers.get("range") === "bytes=0-0";
}

/** Réponse partielle d'un octet, qui annonce la taille totale du fichier. */
export function sizeResponse(totalBytes) {
  return new MfResponse("x", { status: 206, headers: { "content-range": `bytes 0-0/${totalBytes}` } });
}

/**
 * Construit un Worker de test qui expose soit `collect()`, soit `handleAudit()`.
 * Le gestionnaire `setOutbound(fn)` peut être remplacé entre chaque test sans redémarrer Miniflare.
 */
export async function createTestWorker(mode) {
  const entrySource =
    mode === "collect"
      ? `
        import { collect, AuditError } from "./lib/collect.js";

        async function mockAwareFetch(url, init) {
          const res = await fetch(url, init);
          if (res.headers.get("x-mock-network-error") === "1") {
            await res.body?.cancel().catch(() => {});
            throw new TypeError("Simulated network failure");
          }
          return res;
        }

        export default {
          async fetch(request) {
            const u = new URL(request.url);
            const target = u.searchParams.get("url");
            const pageTimeoutMs = u.searchParams.get("pageTimeoutMs")
              ? Number(u.searchParams.get("pageTimeoutMs"))
              : undefined;
            const resourceTimeoutMs = u.searchParams.get("resourceTimeoutMs")
              ? Number(u.searchParams.get("resourceTimeoutMs"))
              : undefined;
            const totalTimeoutMs = u.searchParams.get("totalTimeoutMs")
              ? Number(u.searchParams.get("totalTimeoutMs"))
              : undefined;

            try {
              const facts = await collect(target, {
                fetch: mockAwareFetch,
                pageTimeoutMs,
                resourceTimeoutMs,
                totalTimeoutMs,
                viaCloudflare: u.searchParams.get("viaCloudflare") === "1",
              });
              return Response.json({ ok: true, facts });
            } catch (err) {
              if (err instanceof AuditError) {
                return Response.json({ ok: false, code: err.code });
              }
              return Response.json({ ok: false, unexpected: String(err) }, { status: 500 });
            }
          },
        };
      `
      : `
        import { handleAudit } from "./functions/api/audit.js";
        import { collect } from "./lib/collect.js";

        async function mockAwareFetch(url, init) {
          const res = await fetch(url, init);
          if (res.headers.get("x-mock-network-error") === "1") {
            await res.body?.cancel().catch(() => {});
            throw new TypeError("Simulated network failure");
          }
          return res;
        }

        const brokenCache = {
          async match() { throw new Error("Cache API unavailable"); },
          async put() { throw new Error("Cache API unavailable"); },
        };

        export default {
          async fetch(request) {
            const deps = { fetch: mockAwareFetch };

            const pageTimeout = request.headers.get("x-test-page-timeout-ms");
            if (pageTimeout) {
              const ms = Number(pageTimeout);
              deps.collect = (input, opts) =>
                collect(input, { ...opts, fetch: mockAwareFetch, pageTimeoutMs: ms });
            }
            if (request.headers.get("x-test-broken-cache") === "1") {
              deps.cache = brokenCache;
            }
            if (request.headers.get("x-test-throw-report") === "1") {
              deps.buildReport = () => {
                throw new Error("SECRET_INTERNAL_STACK_TOKEN");
              };
            }

            return handleAudit(request, deps);
          },
        };
      `;

  const bundled = await build({
    stdin: {
      contents: entrySource,
      resolveDir: PROJECT_ROOT,
      loader: "js",
    },
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    plugins: mode === "api" ? [stubReportPlugin] : [],
  });

  const workerCode = bundled.outputFiles[0].text;
  let outboundHandler = () => new MfResponse("Not mocked", { status: 404 });

  const mf = new Miniflare({
    host: "127.0.0.1",
    workers: [
      {
        config: {
          name: `constat-test-${mode}`,
          compatibilityDate: "2026-01-01",
          manifest: {
            mainModule: "worker.js",
            modules: {
              "worker.js": { type: "esm", contents: workerCode },
            },
          },
        },
        dev: {
          cacheAPI: true,
          outboundService: {
            type: "fetcher",
            handler(request) {
              return outboundHandler(request);
            },
          },
        },
      },
    ],
  });

  return {
    mf,
    Response: MfResponse,
    setOutbound(fn) {
      outboundHandler = fn;
    },
    async dispatch(pathAndQuery, init) {
      return mf.dispatchFetch(`http://127.0.0.1${pathAndQuery}`, init);
    },
    async dispose() {
      await mf.dispose();
    },
  };
}
