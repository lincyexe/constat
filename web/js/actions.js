// Les trois boutons du rapport : PDF, lien, nouvelle analyse.
import { el, typography } from './dom.js';

export function actionBar(report) {
  const print = el('button', { class: 'bouton', type: 'button' }, 'Enregistrer en PDF');
  print.addEventListener('click', () => window.print());

  const copy = el('button', { class: 'bouton bouton-clair', type: 'button' }, 'Copier le lien');
  const feedback = el('p', { class: 'actions-retour', role: 'status' });
  copy.addEventListener('click', () => copyLink(report, feedback));

  return el('div', { class: 'actions' },
    print, copy,
    el('a', { class: 'bouton bouton-clair', href: '/' }, 'Analyser un autre site'),
    feedback);
}

async function copyLink(report, feedback) {
  const query = report.demo ? '?exemple' : `?site=${encodeURIComponent(report.url)}`;
  const link = `${location.origin}/${query}`;
  try {
    await navigator.clipboard.writeText(link);
    feedback.textContent = report.demo ? 'Lien copié.' : typography("Lien copié. L'analyse sera refaite à son ouverture.");
  } catch {
    feedback.textContent = `Copie impossible. Voici le lien : ${link}`;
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
