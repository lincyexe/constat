// Mesure le temps CPU réel (utime + stime) du processus workerd sur des pages de taille croissante.
// Utilise test/helpers/worker.js avec un faux Internet local (127.0.0.1 uniquement).

import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createTestWorker, isWeighing, sizeResponse } from "../test/helpers/worker.js";

const CLK_TCK = Number(execFileSync("getconf", ["CLK_TCK"], { encoding: "utf8" }).trim()) || 100;
const MS_PER_TICK = 1000 / CLK_TCK;

/**
 * Trouve le PID du processus enfant workerd lancé par Miniflare.
 */
function findWorkerdPid(rootPid) {
  const entries = fs.readdirSync("/proc");
  const byParent = new Map();
  const names = new Map();

  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
      const open = stat.indexOf("(");
      const close = stat.lastIndexOf(")");
      if (open === -1 || close === -1) continue;
      const comm = stat.slice(open + 1, close);
      const rest = stat.slice(close + 2).trim().split(/\s+/);
      const ppid = Number(rest[1]);
      names.set(pid, comm);
      if (!byParent.has(ppid)) byParent.set(ppid, []);
      byParent.get(ppid).push(pid);
    } catch {
      // Processus terminé entre-temps.
    }
  }

  const queue = [rootPid];
  const visited = new Set([rootPid]);
  while (queue.length > 0) {
    const current = queue.shift();
    for (const child of byParent.get(current) || []) {
      if (visited.has(child)) continue;
      visited.add(child);
      if ((names.get(child) || "").includes("workerd")) return child;
      queue.push(child);
    }
  }

  throw new Error("Impossible de trouver le processus enfant workerd dans /proc.");
}

/**
 * Lit utime + stime (en millisecondes CPU) depuis /proc/<pid>/stat.
 */
function readCpuMs(pid) {
  const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
  const close = stat.lastIndexOf(")");
  const fields = stat.slice(close + 2).trim().split(/\s+/);
  // Champs 14 (utime) et 15 (stime) -> indices 11 et 12 après le champ 3 (state).
  return (Number(fields[11]) + Number(fields[12])) * MS_PER_TICK;
}

/**
 * Génère une page HTML réaliste contenant environ `targetTags` balises ouvrantes.
 * Pour 1 500 balises, la page pèse environ 80 Ko (et ~800 Ko pour 15 000 balises).
 * Par défaut, les images utilisent des URL data: afin d'isoler le coût de lecture/analyse HTML
 * du coût des 25 requêtes de pesée locales dans Miniflare (mesurées dans un cas dédié).
 */
function buildPage(targetTags, { withExternalResources = false } = {}) {
  if (targetTags === 0) {
    return "<!doctype html>";
  }

  const head = [
    "<!doctype html>",
    '<html lang="fr">',
    "<head>",
    '<meta charset="utf-8">',
    "<title>Boulangerie &amp; P&acirc;tisserie Dupont - Mulhouse</title>",
    '<meta name="description" content="Pains au levain naturel, viennoiseries maison et patisseries traditionnelles.">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta property="og:title" content="Boulangerie Dupont">',
    '<meta property="og:description" content="Artisan boulanger a Mulhouse">',
    '<meta property="og:image" content="/img/og.jpg">',
    '<link rel="canonical" href="https://bench.example.fr/">',
    '<link rel="icon" href="/favicon.ico">',
    withExternalResources ? '<link rel="stylesheet" href="/css/main.css">' : "<style>body{margin:0}</style>",
    "</head>",
    "<body>",
    '<header><h1>Boulangerie Dupont</h1><nav><a href="/pains">Pains</a><a href="/contact">Contact</a></nav></header>',
    "<main>",
  ].join("\n");

  const footer = [
    "</main>",
    '<footer><p>Appelez-nous au 03 89 45 67 89 ou bonjour@bench-dupont.fr.</p>',
    '<a href="/mentions-legales">Mentions l&eacute;gales</a>',
    '<a href="/confidentialite">Politique de confidentialit&eacute;</a></footer>',
    withExternalResources
      ? '<script src="https://www.googletagmanager.com/gtag/js?id=G-BENCH123"></script>'
      : "<script>window.__ready = true;</script>",
    "</body></html>",
  ].join("\n");

  // 24 balises autour + 6 balises par carte (~325 octets par carte -> ~80 Ko pour 1 500 balises).
  const baseTags = 24;
  const cardCount = Math.max(1, Math.round((targetTags - baseTags) / 6));
  const cards = new Array(cardCount);
  for (let i = 0; i < cardCount; i++) {
    const imgSrc = withExternalResources
      ? `/img/photo-${i}.jpg`
      : "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    cards[i] =
      `<article class="card" id="c-${i}">` +
      `<h3>Sp&eacute;cialit&eacute; maison ${i}</h3>` +
      `<p class="desc">Farines locales &agrave; Mulhouse, cuisson chaque matin, 12,50 &euro;.</p>` +
      `<a class="btn" href="/produit/${i}"><span class="ico"></span>Voir produit ${i}</a>` +
      `<img src="${imgSrc}" alt="Photo ${i}" width="400" height="300">` +
      `</article>`;
  }

  return `${head}\n${cards.join("\n")}\n${footer}`;
}

function setPageMock(env, html) {
  env.setOutbound((req) => {
    const u = new URL(req.url);
    if (req.method === "GET" && u.pathname === "/" && u.protocol === "https:") {
      return new env.Response(html, {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "strict-transport-security": "max-age=31536000",
          "x-content-type-options": "nosniff",
        },
      });
    }
    if (isWeighing(req)) return sizeResponse(24000);
    return new env.Response("", { status: 404 });
  });
}

async function runBatch(env, workerdPid, html, { minRuns = 40, maxRuns = 250, targetCpuMs = 500, maxWallMs = 8000 } = {}) {
  setPageMock(env, html);

  for (let i = 0; i < 8; i++) {
    const res = await env.dispatch(`/?url=${encodeURIComponent(`https://warmup-${i}.fr/`)}`);
    const data = await res.json();
    if (!data.ok) throw new Error(`Échec chauffe: ${JSON.stringify(data)}`);
  }

  const cpuBefore = readCpuMs(workerdPid);
  const wallBefore = performance.now();
  let runs = 0;

  while (runs < maxRuns) {
    const res = await env.dispatch(`/?url=${encodeURIComponent(`https://bench-${runs}.fr/`)}`);
    const data = await res.json();
    if (!data.ok) throw new Error(`Échec mesure: ${JSON.stringify(data)}`);
    runs += 1;

    const elapsedCpu = readCpuMs(workerdPid) - cpuBefore;
    const elapsedWall = performance.now() - wallBefore;
    if (runs >= minRuns && (elapsedCpu >= targetCpuMs || elapsedWall >= maxWallMs)) {
      break;
    }
  }

  const totalCpuMs = readCpuMs(workerdPid) - cpuBefore;
  const totalWallMs = performance.now() - wallBefore;
  return {
    runs,
    totalCpuMs,
    cpuPerReqMs: totalCpuMs / runs,
    wallPerReqMs: totalWallMs / runs,
  };
}

async function main() {
  const env = await createTestWorker("collect");
  try {
    await env.mf.ready;
    const workerdPid = findWorkerdPid(process.pid);
    console.log(`Processus workerd PID=${workerdPid} (résolution /proc/stat : ${MS_PER_TICK} ms/tick)`);

    // 1. Toute première requête (à froid) sur une page de 1 500 balises (~80 Ko).
    const coldHtml = buildPage(1500);
    setPageMock(env, coldHtml);
    const coldCpuBefore = readCpuMs(workerdPid);
    const coldWallBefore = performance.now();
    const coldRes = await env.dispatch(`/?url=${encodeURIComponent("https://cold-start.fr/")}`);
    const coldJson = await coldRes.json();
    const coldCpuMs = readCpuMs(workerdPid) - coldCpuBefore;
    const coldWallMs = performance.now() - coldWallBefore;
    if (!coldJson.ok) throw new Error(`Échec à froid: ${JSON.stringify(coldJson)}`);

    console.log(
      `\nÀ froid (1re requête, 1 500 balises, ${(Buffer.byteLength(coldHtml) / 1024).toFixed(1)} Ko) : ` +
      `CPU workerd = ${coldCpuMs.toFixed(1)} ms (résolution ${MS_PER_TICK} ms), temps écoulé = ${coldWallMs.toFixed(1)} ms`,
    );

    // 2. Mesures à chaud : part fixe (page vide) puis 100, 1 500, 6 000 et 15 000 balises,
    //    plus un cas complet avec 25 requêtes de pesée.
    const cases = [
      { label: "Vide (part fixe)", tags: 0, pageOpts: {}, runOpts: { minRuns: 80, maxRuns: 300, targetCpuMs: 600 } },
      { label: "100 balises", tags: 100, pageOpts: {}, runOpts: { minRuns: 80, maxRuns: 250, targetCpuMs: 600 } },
      { label: "1 500 balises", tags: 1500, pageOpts: {}, runOpts: { minRuns: 60, maxRuns: 200, targetCpuMs: 600 } },
      { label: "6 000 balises", tags: 6000, pageOpts: {}, runOpts: { minRuns: 40, maxRuns: 150, targetCpuMs: 700 } },
      { label: "15 000 balises", tags: 15000, pageOpts: {}, runOpts: { minRuns: 25, maxRuns: 100, targetCpuMs: 800 } },
      { label: "1 500 balises + 25 pesées", tags: 1500, pageOpts: { withExternalResources: true }, runOpts: { minRuns: 30, maxRuns: 100, targetCpuMs: 700 } },
    ];

    const rows = [];
    let fixedCpuMs = 0;

    for (const c of cases) {
      const html = buildPage(c.tags, c.pageOpts);
      const sizeKb = Buffer.byteLength(html) / 1024;
      const result = await runBatch(env, workerdPid, html, c.runOpts);
      if (c.tags === 0) fixedCpuMs = result.cpuPerReqMs;
      rows.push({
        Cas: c.label,
        "Taille (Ko)": Number(sizeKb.toFixed(1)),
        Requêtes: result.runs,
        "CPU total (ms)": Number(result.totalCpuMs.toFixed(0)),
        "CPU/req (ms)": Number(result.cpuPerReqMs.toFixed(2)),
        "CPU net (ms)": Number(Math.max(0, result.cpuPerReqMs - fixedCpuMs).toFixed(2)),
        "Écoulé/req (ms)": Number(result.wallPerReqMs.toFixed(2)),
      });
    }

    console.log("");
    console.table(rows);
  } finally {
    await env.dispose();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
