// Les trois boutons du rapport : PDF, lien, nouvelle analyse.
import { el, texts, typography } from './dom.js';

export function actionBar(report) {
  const { actions: t, homePath } = texts();
  const print = el('button', { class: 'bouton', type: 'button' }, t.print);
  print.addEventListener('click', () => window.print());

  const copy = el('button', { class: 'bouton bouton-clair', type: 'button' }, t.copy);
  const feedback = el('p', { class: 'actions-retour', role: 'status' });
  copy.addEventListener('click', () => copyLink(report, feedback));

  return el('div', { class: 'actions' },
    print, copy,
    el('a', { class: 'bouton bouton-clair', href: homePath }, t.anotherSite),
    feedback);
}

async function copyLink(report, feedback) {
  const { actions: t, homePath, exampleQuery } = texts();
  const query = report.demo ? exampleQuery : `?site=${encodeURIComponent(report.url)}`;
  const link = `${location.origin}${homePath}${query}`;
  try {
    await navigator.clipboard.writeText(link);
    feedback.textContent = typography(report.demo ? t.copiedDemo : t.copiedLive);
  } catch {
    feedback.textContent = t.copyFailed(link);
  }
}

// À l'impression, tous les points repliés s'ouvrent, puis reprennent leur état.
let closedDetails = [];
window.addEventListener('beforeprint', () => {
  closedDetails = [...document.querySelectorAll('details:not([open])')];
  for (const details of closedDetails) details.open = true;
});
window.addEventListener('afterprint', () => {
  for (const details of closedDetails) details.open = false;
});
