// Écran d'erreur : le message de l'API tel quel, puis quoi faire ensuite.
import { el } from './dom.js';
import { shortAddress } from './format.js';

const NEXT_STEP = {
  INVALID_URL: "Une adresse de site ressemble à ma-boutique.fr. Vérifiez l'orthographe, puis réessayez.",
  BLOCKED_HOST: "Constat n'analyse que les sites ouverts au public, avec un nom comme ma-boutique.fr.",
  FORBIDDEN: "Relancez l'analyse avec le champ ci-dessous.",
  RATE_LIMITED: "Attendez une dizaine de minutes avant de relancer une analyse. En attendant, l'exemple reste disponible.",
  UNREACHABLE: "Ouvrez ce site dans votre navigateur. S'il ne s'affiche pas non plus, prévenez la personne qui le gère.",
  TIMEOUT: 'Le site est peut-être surchargé. Réessayez dans quelques minutes.',
  REFUSED: "Certains sites bloquent les robots, même bien intentionnés. Ce n'est pas un défaut : Constat préfère ne rien noter.",
  HTTP_ERROR: "Vérifiez que l'adresse mène bien à la page d'accueil du site.",
  NOT_HTML: "Donnez l'adresse de la page d'accueil, pas celle d'une image ou d'un document.",
  TOO_MANY_REDIRECTS: 'Le site renvoie sans fin vers une autre adresse. Signalez-le à la personne qui le gère.',
  SERVER_ERROR: 'Réessayez dans quelques minutes.',
  OFFLINE: 'Vérifiez votre connexion internet, puis réessayez.',
};
const RETRY = ['UNREACHABLE', 'TIMEOUT', 'HTTP_ERROR', 'REFUSED', 'SERVER_ERROR', 'OFFLINE'];

export function errorView(error, site = '') {
  const known = error.code in NEXT_STEP;
  const message = known ? error.message : "Le rapport n'a pas pu être affiché.";

  return el('section', { class: 'feuille message erreur' },
    el('h1', { tabindex: '-1' }, "L'analyse n'a pas abouti"),
    site ? el('p', { class: 'adresse discret' }, shortAddress(site)) : null,
    el('p', { class: 'erreur-message' }, message),
    el('p', {}, known ? NEXT_STEP[error.code] : 'Réessayez dans quelques minutes.'),
    retryButton(error.code),
    addressForm(site),
    el('p', {}, el('a', { href: '/?exemple' }, 'Voir un exemple')),
  );
}

function retryButton(code) {
  if (!RETRY.includes(code)) return null;
  const button = el('button', { class: 'bouton bouton-clair', type: 'button' }, 'Réessayer');
  button.addEventListener('click', () => location.reload());
  return el('div', { class: 'actions' }, button);
}

function addressForm(site) {
  return el('form', { class: 'demande', action: '/', method: 'get' },
    el('label', { for: 'autre-site' }, 'Adresse à analyser'),
    el('div', { class: 'demande-ligne' },
      el('input', {
        id: 'autre-site', name: 'site', type: 'text', inputmode: 'url', autocomplete: 'url',
        autocapitalize: 'none', spellcheck: 'false', maxlength: '2000', required: '', value: site,
      }),
      el('button', { class: 'bouton', type: 'submit' }, 'Analyser'),
    ),
  );
}
