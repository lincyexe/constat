// Assembles the report: result, priorities, sketch, themes, details in two columns.
// Used by the website and by the standalone HTML report (lib/html-report.js).
import { sketch } from './sketch.js';
import { checkbox, el, stroke, svg, texts } from './dom.js';
import { formatBytes, formatDate, formatSeconds } from './format.js';
import { shortPoint, problemPoint } from './finding.js';

// options.actions: builds the button bar (absent from the standalone report).
// options.siteUrl: address of the Constat website, for links that work outside of it.
// options.author:  "Prepared by ...".
export function reportView(report, { actions = () => null, siteUrl = '', author = '' } = {}) {
  const t = texts().report;
  const origin = originOf(report.url);
  const findings = (report.findings ?? []).map((finding) => shortenEvidence(finding, origin));
  const byStatus = (status) => findings.filter((finding) => finding.status === status);
  // The engine has already sorted them: problems first, then improvements. Numbers follow that order.
  const toFix = [...byStatus('problem'), ...byStatus('improve')]
    .map((finding, index) => ({ ...finding, number: index + 1 }));

  return el('article', { class: 'rapport' },
    report.demo ? demoBanner(siteUrl) : null,
    el('div', { class: 'feuille' },
      heading(report, author),
      result(report),
      el('div', { class: 'rapport-haut' }, priorities(toFix), sketch(toFix)),
    ),
    actions(report),
    el('div', { class: 'feuille feuille-double' }, themes(report), measures(report.facts ?? {})),
    el('div', { class: 'colonnes' },
      problemColumn(toFix, report.categories ?? []),
      goodColumn(byStatus('ok')),
    ),
    unknownPoints(byStatus('unknown')),
    el('p', { class: 'reserve-legale' },
      t.legalNote,
      el('a', { href: siteUrl + texts().methodPath }, t.legalLink)),
    actions(report),
  );
}

function originOf(address) {
  return URL.canParse(address) ? new URL(address).origin : '';
}

// Files of the website are shown without repeating its address: /photos/window.jpg
function shortenEvidence(finding, siteOrigin) {
  const raw = Array.isArray(finding.evidence) ? finding.evidence : [];
  const evidence = siteOrigin
    ? raw.map((text) => (text.startsWith(`${siteOrigin}/`) ? text.slice(siteOrigin.length) : text))
    : raw;
  return { ...finding, evidence };
}

function demoBanner(siteUrl) {
  const { report: t, homePath } = texts();
  return el('p', { class: 'bandeau-demo' },
    el('strong', {}, t.demoTitle),
    t.demoBody,
    el('a', { href: siteUrl + homePath }, t.demoLink));
}

function heading(report, author) {
  const t = texts().report;
  const formattedDate = formatDate(report.analyzedAt);
  const lines = [
    author ? el('span', {}, t.preparedBy(author)) : null,
    formattedDate ? el('span', {}, t.analyzedOn(formattedDate)) : null,
  ].filter(Boolean);
  return el('header', { class: 'rapport-tete' },
    el('h1', { tabindex: '-1' }, t.headingPrefix, el('span', { class: 'adresse' }, report.host || '')),
    lines.length ? el('p', { class: 'discret' }, ...lines) : null);
}

// --- Score and verdict -----------------------------------------------------

function result(report) {
  const t = texts().report;
  return el('section', { class: 'resultat', 'aria-label': t.resultLabel },
    score(report.score),
    el('div', {},
      el('p', { class: 'verdict' }, report.verdict),
      report.score === null ? el('p', {}, whyNoScore(report.facts)) : null,
      report.capped ? el('p', {}, el('strong', {}, t.capped(report.capped.max)), report.capped.reason) : null,
      totals(report.counts),
    ));
}

function score(value) {
  const t = texts().report;
  if (value === null) return el('p', { class: 'note note-absente' }, el('strong', {}, t.noScore));
  return el('p', { class: 'note' },
    el('span', { class: 'invisible' }, t.scorePrefix),
    el('strong', {}, value),
    el('span', {}, '/100'),
    stroke('cercle', 'cercle'));
}

function whyNoScore(facts) {
  const t = texts().report;
  return (facts?.jsRendered ? t.whyNoScoreJs : t.whyNoScoreOther) + t.whyNoScoreSuffix;
}

function totals(counts) {
  const { report: t, status } = texts();
  const shown = ['problem', 'improve', 'ok', 'unknown'].filter((name) => name !== 'unknown' || counts.unknown);
  return el('ul', { class: 'totaux' },
    ...shown.map((name) => el('li', {}, checkbox(status[name].mark), t.totals[name](counts[name]))));
}

// --- The three priorities --------------------------------------------------

function priorities(toFix) {
  const { report: t, effort, who } = texts();
  const first = toFix.slice(0, 3);
  return el('section', { class: 'priorites' },
    el('h2', {}, t.priorities[first.length]),
    el('ol', {}, ...first.map((finding) =>
      el('li', {},
        el('span', { class: 'numero', 'aria-hidden': 'true' }, finding.number),
        el('div', {},
          el('h3', {}, el('a', { href: `#point-${finding.number}` }, finding.title)),
          el('p', {}, finding.detail),
          el('p', { class: 'discret' }, `${effort[finding.effort]} · ${who[finding.who]}`),
        )))));
}

// --- Themes and measurements -----------------------------------------------

function themes(report) {
  const t = texts().report;
  return el('section', { class: 'themes' },
    el('h2', {}, t.themesTitle),
    el('ul', {}, ...report.categories.map((category) =>
      el('li', {},
        el('span', { class: 'theme-nom' }, category.label),
        gauge(category.score ?? 0),
        el('strong', {}, category.score ?? '–', category.score === null ? null : el('span', { class: 'invisible' }, t.outOf100)),
        el('span', { class: 'discret' }, themeSummary(category))))));
}

function gauge(value) {
  return svg('svg', { class: 'jauge', viewBox: '0 0 100 10', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('rect', { width: value, height: 10 }));
}

function themeSummary({ counts, score: value }) {
  const t = texts().report;
  if (value === null) return t.themeUnverifiable;
  const parts = ['problem', 'improve'].filter((name) => counts[name]).map((name) => t.totals[name](counts[name]));
  return parts.join(', ') || t.themeNothing;
}

function measures(facts) {
  const { measures: names, ...t } = texts().report;
  const known = (value) => value !== null && value !== undefined;
  const rows = [
    known(facts.responseMs) ? [names.responseTime, formatSeconds(facts.responseMs)] : null,
    known(facts.totalBytes) ? [names.pageWeight, formatBytes(facts.totalBytes)] : null,
    facts.found && known(facts.measured) ? [names.filesMeasured, names.filesOf(facts.measured, facts.found)] : null,
    known(facts.redirects) ? [names.redirects, facts.redirects] : null,
    facts.generator ? [names.generator, facts.generator] : null,
  ].filter(Boolean);

  return el('section', { class: 'mesures' },
    el('h2', {}, t.measuresTitle),
    el('dl', {}, ...rows.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value)))),
    facts.truncated ? el('p', { class: 'discret' }, t.truncated) : null);
}

// --- Details ---------------------------------------------------------------

function problemColumn(toFix, categories) {
  const t = texts().report;
  const labels = new Map(categories.map(({ id, label }) => [id, label]));
  return el('section', { class: 'colonne colonne-jaune' },
    el('h2', { class: 'bande bande-jaune' }, t.problemTitle, el('span', {}, toFix.length)),
    toFix.length ? null : el('p', { class: 'colonne-vide' }, t.problemEmpty),
    ...toFix.map((finding) => problemPoint(finding, labels.get(finding.category))));
}

function goodColumn(findings) {
  const t = texts().report;
  return el('section', { class: 'colonne colonne-bleue' },
    el('h2', { class: 'bande bande-bleue' }, t.goodTitle, el('span', {}, findings.length)),
    findings.length ? null : el('p', { class: 'colonne-vide' }, t.goodEmpty),
    ...findings.map(shortPoint));
}

function unknownPoints(findings) {
  if (findings.length === 0) return null;
  const t = texts().report;
  return el('section', { class: 'feuille non-verifiables' },
    el('h2', {}, t.unknownTitle),
    el('p', {}, t.unknownIntro),
    ...findings.map(shortPoint));
}
