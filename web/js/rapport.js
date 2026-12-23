// Assemble le rapport : résultat, priorités, croquis, thèmes, détail en deux colonnes.
import { actionBar } from './actions.js';
import { sketch } from './croquis.js';
import { checkbox, el, stroke } from './dom.js';
import { EFFORT, STATUS, WHO, formatBytes, formatDate, formatSeconds, plural } from './format.js';
import { shortPoint, problemPoint } from './point.js';

export function reportView(report) {
  let siteOrigin = '';
  try {
    if (report.url) siteOrigin = new URL(report.url).origin;
  } catch {
    siteOrigin = '';
  }
  const findings = (report.findings ?? []).map((finding) => shortenEvidence(finding, siteOrigin));
  const byStatus = (status) => findings.filter((finding) => finding.status === status);
  // Le moteur trie déjà : problèmes d'abord, puis améliorations. Le numéro suit cet ordre.
  const toFix = [...byStatus('problem'), ...byStatus('improve')]
    .map((finding, index) => ({ ...finding, number: index + 1 }));

  return el('article', { class: 'rapport' },
    report.demo ? demoBanner() : null,
    el('div', { class: 'feuille' },
      heading(report),
      result(report),
      el('div', { class: 'rapport-haut' }, priorities(toFix), sketch(toFix)),
    ),
    actionBar(report),
    el('div', { class: 'feuille feuille-double' }, themes(report), measures(report.facts ?? {})),
    el('div', { class: 'colonnes' },
      problemColumn(toFix, report.categories ?? []),
      goodColumn(byStatus('ok')),
    ),
    unknownPoints(byStatus('unknown')),
    el('p', { class: 'reserve-legale' },
      "Constat regarde une seule page et ne donne pas d'avis juridique. ",
      el('a', { href: '/methode' }, 'Comment la note est calculée')),
    actionBar(report),
  );
}

// Les fichiers du site s'affichent sans répéter son adresse : /photos/vitrine.jpg
function shortenEvidence(finding, siteOrigin) {
  const raw = Array.isArray(finding.evidence) ? finding.evidence : [];
  const evidence = siteOrigin
    ? raw.map((text) => (text.startsWith(`${siteOrigin}/`) ? text.slice(siteOrigin.length) : text))
    : raw;
  return { ...finding, evidence };
}

function demoBanner() {
  return el('p', { class: 'bandeau-demo' },
    el('strong', {}, "Rapport d'exemple."),
    " Ce commerce est fictif : la boulangerie et son site n'existent pas. ",
    el('a', { href: '/' }, 'Analyser un vrai site'));
}

function heading(report) {
  const formattedDate = formatDate(report.analyzedAt);
  return el('header', { class: 'rapport-tete' },
    el('h1', { tabindex: '-1' }, 'Constat du site ', el('span', { class: 'adresse' }, report.host || '')),
    formattedDate ? el('p', { class: 'discret' }, `Page analysée le ${formattedDate}`) : null);
}

// --- Note et verdict -------------------------------------------------------

function result(report) {
  return el('section', { class: 'resultat', 'aria-label': 'Résultat' },
    score(report.score),
    el('div', {},
      el('p', { class: 'verdict' }, report.verdict),
      report.score === null ? el('p', {}, whyNoScore(report.facts)) : null,
      report.capped ? el('p', {}, el('strong', {}, `Note limitée à ${report.capped.max} sur 100. `), report.capped.reason) : null,
      totals(report.counts),
    ));
}

function score(value) {
  if (value === null) return el('p', { class: 'note note-absente' }, el('strong', {}, 'Pas de note'));
  return el('p', { class: 'note' },
    el('span', { class: 'invisible' }, 'Note : '),
    el('strong', {}, value),
    el('span', {}, '/100'),
    stroke('cercle', 'cercle'));
}

function whyNoScore(facts) {
  const reason = facts.jsRendered
    ? 'Cette page se remplit avec du JavaScript, que Constat ne lance pas : il en voit trop peu. '
    : "Trop peu de points ont pu être vérifiés sur cette page. ";
  return `${reason}Donner une note serait trompeur. Les points vérifiés restent valables.`;
}

function totals(counts) {
  const items = [
    ['problem', `${counts.problem} à corriger`],
    ['improve', `${counts.improve} à améliorer`],
    ['ok', plural(counts.ok, 'bon point', 'bons points')],
  ];
  if (counts.unknown) {
    items.push(['unknown', plural(counts.unknown, 'non vérifiable', 'non vérifiables')]);
  }
  return el('ul', { class: 'totaux' },
    ...items.map(([status, text]) => el('li', {}, checkbox(STATUS[status].mark), text)));
}

// --- Les trois priorités ---------------------------------------------------

function priorities(toFix) {
  const first = toFix.slice(0, 3);
  const titles = [
    "Rien à corriger parmi les points vérifiés",
    "La chose à corriger d'abord",
    "Les 2 choses à corriger d'abord",
    "Les 3 choses à corriger d'abord",
  ];
  return el('section', { class: 'priorites' },
    el('h2', {}, titles[first.length]),
    el('ol', {}, ...first.map((finding) =>
      el('li', {},
        el('span', { class: 'numero', 'aria-hidden': 'true' }, finding.number),
        el('div', {},
          el('h3', {}, el('a', { href: `#point-${finding.number}` }, finding.title)),
          el('p', {}, finding.detail),
          el('p', { class: 'discret' }, `${EFFORT[finding.effort]} · ${WHO[finding.who]}`),
        )))));
}

// --- Thèmes et mesures -----------------------------------------------------

function themes(report) {
  return el('section', { class: 'themes' },
    el('h2', {}, 'Note par thème'),
    el('ul', {}, ...report.categories.map((category) => {
      const bar = el('span', { class: 'jauge', 'aria-hidden': 'true' });
      bar.style.setProperty('--note', `${category.score ?? 0}%`);
      return el('li', {},
        el('span', { class: 'theme-nom' }, category.label),
        bar,
        el('strong', {}, category.score ?? '–', category.score === null ? null : el('span', { class: 'invisible' }, ' sur 100')),
        el('span', { class: 'discret' }, themeSummary(category)));
    })));
}

function themeSummary({ counts, score }) {
  if (score === null) return 'Non vérifiable';
  const parts = [];
  if (counts.problem) parts.push(`${counts.problem} à corriger`);
  if (counts.improve) parts.push(`${counts.improve} à améliorer`);
  return parts.join(', ') || 'Rien à corriger';
}

function measures(facts) {
  const rows = [];
  if (facts.responseMs !== null && facts.responseMs !== undefined) rows.push(['Temps de réponse', formatSeconds(facts.responseMs)]);
  if (facts.totalBytes !== null && facts.totalBytes !== undefined) rows.push(['Poids mesuré', formatBytes(facts.totalBytes)]);
  if (facts.found && facts.measured !== null && facts.measured !== undefined) rows.push(['Fichiers mesurés', `${facts.measured} sur ${facts.found}`]);
  if (facts.redirects !== null && facts.redirects !== undefined) rows.push(['Redirections', facts.redirects]);
  if (facts.generator) rows.push(['Fabriqué avec', facts.generator]);

  return el('section', { class: 'mesures' },
    el('h2', {}, 'Mesures'),
    el('dl', {}, ...rows.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value)))),
    facts.truncated ? el('p', { class: 'discret' }, "Page très longue : seul le début a été lu.") : null);
}

// --- Détail ----------------------------------------------------------------

function problemColumn(toFix, categories) {
  const labels = new Map(categories.map(({ id, label }) => [id, label]));
  return el('section', { class: 'colonne colonne-jaune' },
    el('h2', { class: 'bande bande-jaune' }, 'Ce qui coince', el('span', {}, toFix.length)),
    toFix.length ? null : el('p', { class: 'colonne-vide' }, "Rien à signaler sur les points vérifiés."),
    ...toFix.map((finding) => problemPoint(finding, labels.get(finding.category))));
}

function goodColumn(findings) {
  return el('section', { class: 'colonne colonne-bleue' },
    el('h2', { class: 'bande bande-bleue' }, 'Ce qui va', el('span', {}, findings.length)),
    findings.length ? null : el('p', { class: 'colonne-vide' }, "Aucun bon point n'a pu être confirmé."),
    ...findings.map(shortPoint));
}

function unknownPoints(findings) {
  if (findings.length === 0) return null;
  return el('section', { class: 'feuille non-verifiables' },
    el('h2', {}, "Ce que Constat n'a pas pu vérifier"),
    el('p', {}, 'Ces points ne comptent pas dans la note, ni en bien ni en mal. Le site a peut-être tout bon : demandez à la personne qui le gère.'),
    ...findings.map(shortPoint));
}
