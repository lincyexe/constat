import { CATEGORIES, getAdvice } from "./advice.js";
import { ALL_RULES } from "./rules/index.js";
import { clipText, sanitizeEvidence } from "./rules/helpers.js";

const STATUS_POINTS = {
  ok: 1,
  improve: 0.5,
  problem: 0,
};

const STATUS_ORDER = {
  problem: 0,
  improve: 1,
  unknown: 2,
  ok: 3,
};

function extractHost(url) {
  if (typeof url !== "string" || !url.trim()) {
    return "";
  }
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function countStatuses(findings) {
  const counts = { ok: 0, improve: 0, problem: 0, unknown: 0 };
  for (const finding of findings) {
    if (finding.status in counts) {
      counts[finding.status] += 1;
    }
  }
  return counts;
}

export function computeScore(findings) {
  let totalWeight = 0;
  let verifiableWeight = 0;
  let weightedPoints = 0;

  for (const finding of findings) {
    totalWeight += finding.weight;
    if (finding.status !== "unknown") {
      verifiableWeight += finding.weight;
      weightedPoints += (STATUS_POINTS[finding.status] ?? 0) * finding.weight;
    }
  }

  // Note impossible à calculer si moins de la moitié du poids est vérifiable.
  if (totalWeight === 0 || verifiableWeight < totalWeight / 2) {
    return null;
  }

  return Math.round((100 * weightedPoints) / verifiableWeight);
}

function applyCaps(rawScore, findings) {
  if (rawScore === null) {
    return { score: null, capped: null };
  }

  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  const activeCaps = [];

  if (byId.get("https")?.status === "problem") {
    activeCaps.push({
      max: 40,
      ruleId: "https",
      reason: "Votre site n'utilise pas de connexion sécurisée HTTPS.",
    });
  }
  if (byId.get("indexable")?.status === "problem") {
    activeCaps.push({
      max: 60,
      ruleId: "indexable",
      reason: "Votre site demande à Google de ne pas l'afficher.",
    });
  }

  activeCaps.sort((a, b) => a.max - b.max);
  const strongest = activeCaps[0];

  if (strongest && rawScore > strongest.max) {
    return {
      score: strongest.max,
      capped: { max: strongest.max, reason: strongest.reason },
      cappedRuleId: strongest.ruleId,
    };
  }

  return { score: rawScore, capped: null, cappedRuleId: null };
}

function buildVerdict({ score, capped, cappedRuleId, counts, sortedFindings, facts }) {
  if (score === null) {
    if (facts?.html?.jsRendered === true) {
      return "Votre page dépend fortement de JavaScript\u00a0: trop peu d'éléments ont pu être vérifiés pour calculer une note fiable.";
    }
    return "Trop peu d'éléments ont pu être vérifiés pour calculer une note fiable pour votre site.";
  }

  if (capped) {
    const blocker =
      sortedFindings.find((item) => item.id === cappedRuleId) || sortedFindings[0];
    if (counts.problem === 1) {
      return `Votre site présente 1 point bloquant majeur\u00a0: «\u00a0${blocker.title}\u00a0» (note plafonnée à ${score}/100).`;
    }
    return `Votre site présente ${counts.problem} points importants à corriger en priorité, à commencer par «\u00a0${blocker.title}\u00a0» (note plafonnée à ${score}/100).`;
  }

  const first = sortedFindings[0];
  let intro = "Votre site demande plusieurs corrections";
  if (score >= 75) {
    intro = "Votre site est globalement solide";
  } else if (score >= 50) {
    intro = "Votre site a de bonnes bases";
  }

  if (counts.problem === 1) {
    return `${intro}, mais 1 point important mérite une correction rapide\u00a0: «\u00a0${first.title}\u00a0».`;
  }
  if (counts.problem > 1) {
    return `${intro}, mais ${counts.problem} points importants méritent une correction rapide, à commencer par «\u00a0${first.title}\u00a0».`;
  }
  if (counts.improve === 1) {
    return `Aucun problème grave détecté, seul 1 point reste à améliorer\u00a0: «\u00a0${first.title}\u00a0».`;
  }
  if (counts.improve > 1) {
    return `Aucun problème grave détecté, mais ${counts.improve} points peuvent être améliorés, en commençant par «\u00a0${first.title}\u00a0».`;
  }
  if (counts.unknown === 0) {
    return "Bravo\u00a0: tous les points vérifiés sont au vert sur votre page d'accueil.";
  }
  if (counts.unknown === 1) {
    return "Tous les points vérifiés sont au vert sur votre page d'accueil (1 point n'a pas pu être vérifié).";
  }
  return `Tous les points vérifiés sont au vert sur votre page d'accueil (${counts.unknown} points n'ont pas pu être vérifiés).`;
}

function summarizeFacts(facts) {
  const resources = facts?.resources;
  const hasResourceTotal =
    resources &&
    typeof resources.totalBytes === "number" &&
    !(typeof resources.found === "number" && resources.found > 0 && resources.measured === 0);

  const htmlBytes = typeof facts?.html?.bytes === "number" ? facts.html.bytes : 0;
  const totalBytes = hasResourceTotal ? htmlBytes + resources.totalBytes : null;

  const generator =
    typeof facts?.html?.generator === "string" && facts.html.generator.trim()
      ? clipText(facts.html.generator.trim())
      : null;

  return {
    responseMs: typeof facts?.responseMs === "number" ? facts.responseMs : null,
    totalBytes,
    measured: typeof resources?.measured === "number" ? resources.measured : null,
    found: typeof resources?.found === "number" ? resources.found : null,
    redirects: Array.isArray(facts?.redirects) ? facts.redirects.length : null,
    generator,
    jsRendered: typeof facts?.html?.jsRendered === "boolean" ? facts.html.jsRendered : null,
    truncated: typeof facts?.html?.truncated === "boolean" ? facts.html.truncated : null,
  };
}

export function buildReport(facts, options = {}) {
  const safeFacts = facts && typeof facts === "object" ? facts : {};

  const evaluated = ALL_RULES.map((rule, index) => {
    const result = rule.evaluate(safeFacts);
    const advice = getAdvice(rule.id, result.status);
    return {
      index,
      finding: {
        id: rule.id,
        category: rule.category,
        weight: rule.weight,
        status: result.status,
        title: advice.title,
        detail: clipText(result.detail),
        evidence: sanitizeEvidence(result.evidence),
        why: advice.why,
        fix: advice.fix,
        effort: advice.effort,
        who: advice.who,
      },
    };
  });

  const findings = evaluated.map((entry) => entry.finding);
  const counts = countStatuses(findings);
  const rawScore = computeScore(findings);
  const { score, capped, cappedRuleId } = applyCaps(rawScore, findings);

  const categories = CATEGORIES.map((category) => {
    const catFindings = findings.filter((item) => item.category === category.id);
    return {
      id: category.id,
      label: category.label,
      score: computeScore(catFindings),
      counts: countStatuses(catFindings),
    };
  });

  const sortedFindings = [...evaluated]
    .sort((a, b) => {
      const statusDiff = STATUS_ORDER[a.finding.status] - STATUS_ORDER[b.finding.status];
      if (statusDiff !== 0) return statusDiff;
      const weightDiff = b.finding.weight - a.finding.weight;
      if (weightDiff !== 0) return weightDiff;
      return a.index - b.index;
    })
    .map((entry) => entry.finding);

  const url = safeFacts.finalUrl || safeFacts.requestedUrl || "";
  const analyzedAt = safeFacts.fetchedAt || new Date().toISOString();

  return {
    version: 1,
    url,
    host: extractHost(url),
    analyzedAt,
    demo: Boolean(options.demo),
    score,
    verdict: buildVerdict({
      score,
      capped,
      cappedRuleId,
      counts,
      sortedFindings,
      facts: safeFacts,
    }),
    capped,
    counts,
    categories,
    findings: sortedFindings,
    facts: summarizeFacts(safeFacts),
  };
}
