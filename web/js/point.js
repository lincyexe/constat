// Un point du rapport. Les trois premiers sont ouverts, les autres se déplient d'un clic.
import { advice, checkbox, el, texts } from './dom.js';

export function problemPoint(finding, theme) {
  const { status, effort, who, point: t } = texts();
  const { label, mark } = status[finding.status];
  const node = el('details', { class: 'point', id: `point-${finding.number}` },
    el('summary', {},
      el('span', { class: 'numero', 'aria-hidden': 'true' }, finding.number),
      el('h3', {}, finding.title),
      el('span', { class: 'statut' }, checkbox(mark), label),
      el('span', { class: 'point-resume' }, finding.detail)),
    el('div', { class: 'releve' },
      el('h4', {}, t.found),
      el('p', {}, finding.detail),
      evidenceList(finding.evidence)),
    el('div', { class: 'explications' },
      el('div', {}, el('h4', {}, t.why), el('p', {}, finding.why)),
      el('div', {}, el('h4', {}, t.fix), el('p', {}, ...advice(finding.fix)))),
    el('dl', { class: 'pratique' },
      fact(t.effort, effort[finding.effort]),
      fact(t.who, who[finding.who]),
      fact(t.theme, theme)));
  node.open = finding.number <= 3;
  return node;
}

export function shortPoint(finding) {
  return el('details', { class: 'point-replie' },
    el('summary', {}, checkbox(texts().status[finding.status].mark), el('h3', {}, finding.title)),
    el('p', {}, finding.detail),
    evidenceList(finding.evidence),
    el('p', { class: 'discret' }, finding.why));
}

function evidenceList(evidence) {
  if (!evidence?.length) return null;
  return el('ul', { class: 'preuves' }, ...evidence.map((text) => el('li', {}, text)));
}

function fact(name, value) {
  return el('div', {}, el('dt', {}, name), el('dd', {}, value));
}
