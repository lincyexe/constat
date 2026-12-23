// Écran d'attente. Le serveur répond en une seule fois : on dit ce qu'il fait,
// sans prétendre savoir où il en est.
import { checkbox, el } from './dom.js';

const SERVER_WORK = [
  "Ouvrir votre page d'accueil, comme un visiteur",
  'Peser les images et les fichiers',
  'Chercher les informations utiles : titre, contact, mentions légales',
  'Calculer la note',
];

export function waitView(site, onCancel) {
  const seconds = el('span', {}, '0 s');
  const cancel = el('button', { class: 'bouton bouton-clair', type: 'button' }, 'Annuler');
  cancel.addEventListener('click', onCancel);

  const start = Date.now();
  const timer = setInterval(() => {
    seconds.textContent = `${Math.round((Date.now() - start) / 1000)}\u00a0s`;
  }, 1000);

  const node = el('section', { class: 'feuille message attente' },
    el('h1', { tabindex: '-1' }, 'Analyse de ', el('span', { class: 'adresse' }, site)),
    el('ol', { class: 'etapes' },
      el('li', { class: 'etape-faite' }, checkbox('coche'), 'Adresse envoyée'),
      el('li', { class: 'etape-en-cours' },
        el('span', { class: 'case' }),
        el('div', {},
          el('p', {}, 'Analyse en cours depuis ', seconds),
          el('ul', {}, ...SERVER_WORK.map((work) => el('li', {}, work))),
        ),
      ),
      el('li', {}, el('span', { class: 'case' }), 'Rapport'),
    ),
    el('p', { class: 'discret' }, "L'analyse s'arrête d'elle-même au bout de 20 secondes si le site ne répond pas."),
    el('div', { class: 'actions' }, cancel),
  );

  return { node, stop: () => clearInterval(timer) };
}
