import { getAdvice, getTexts, renderDetail, renderEvidence } from "./i18n/index.js";
import { ALL_RULES, RULES_BY_ID } from "./rules/index.js";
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

function parseIgnoredRules(ignore) {
  if (ignore === undefined || ignore === null) {
    return new Set();
  }
  if (!Array.isArray(ignore) && !(ignore instanceof Set)) {
    throw new Error("L'option ignore doit être une liste d'identifiants de règles.");
  }
  const ignored = new Set();
  const unknown = [];
  for (const id of ignore) {
    if (typeof id !== "string" || !Object.hasOwn(RULES_BY_ID, id)) {
      unknown.push(String(id));
    } else {
      ignored.add(id);
    }
  }
  if (unknown.length > 0) {
    const pluriel = unknown.length > 1 ? "s" : "";
    throw new Error(
      `Règle${pluriel} inconnue${pluriel} dans ignore : ${unknown.join(", ")}.`,
    );
  }
  return ignored;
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

function applyCaps(rawScore, findings, texts) {
  if (rawScore === null) {
    return { score: null, capped: null, cappedRuleId: null };
  }

  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  const activeCaps = [];

  if (byId.get("https")?.status === "problem") {
    activeCaps.push({ max: 40, ruleId: "https", reason: texts.caps.https });
  }
  if (byId.get("indexable")?.status === "problem") {
    activeCaps.push({ max: 60, ruleId: "indexable", reason: texts.caps.indexable });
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
  const lang = options?.lang ?? "fr";
  const texts = getTexts(lang);
  const ignored = parseIgnoredRules(options?.ignore);
  const safeFacts = facts && typeof facts === "object" ? facts : {};

  const activeRules =
    ignored.size === 0 ? ALL_RULES : ALL_RULES.filter((rule) => !ignored.has(rule.id));

  const evaluated = activeRules.map((rule, index) => {
    const result = rule.evaluate(safeFacts);
    const advice = getAdvice(texts, rule.id, result.status);
    return {
      index,
      finding: {
        id: rule.id,
        category: rule.category,
        weight: rule.weight,
        status: result.status,
        title: advice.title,
        detail: clipText(renderDetail(result.detail, texts)),
        evidence: sanitizeEvidence(renderEvidence(result.evidence, texts)),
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
  const { score, capped, cappedRuleId } = applyCaps(rawScore, findings, texts);

  const categories = texts.categories.map((category) => {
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

  const blocker = capped
    ? sortedFindings.find((item) => item.id === cappedRuleId) || sortedFindings[0]
    : null;
  const url = safeFacts.finalUrl || safeFacts.requestedUrl || "";
  const analyzedAt = safeFacts.fetchedAt || new Date().toISOString();

  return {
    version: 1,
    lang,
    url,
    host: extractHost(url),
    analyzedAt,
    demo: Boolean(options?.demo),
    score,
    verdict: texts.verdict({
      score,
      capped,
      counts,
      blockerTitle: blocker?.title || "",
      firstTitle: sortedFindings[0]?.title || "",
      jsRendered: safeFacts?.html?.jsRendered === true,
    }),
    capped,
    counts,
    categories,
    findings: sortedFindings,
    facts: summarizeFacts(safeFacts),
  };
}
