// Écran d'erreur : le message de l'API tel quel, puis quoi faire ensuite.
import { el, texts } from './dom.js';
import { shortAddress } from './format.js';

const RETRY = ['UNREACHABLE', 'TIMEOUT', 'HTTP_ERROR', 'REFUSED', 'SERVER_ERROR', 'OFFLINE'];

export function errorView(error, site = '') {
  const { error: t, homePath, exampleQuery } = texts();
  const known = error.code in t.nextStep;
  const message = known ? error.message : t.fallbackMessage;

  return el('section', { class: 'feuille message erreur' },
    el('h1', { tabindex: '-1' }, t.title),
    site ? el('p', { class: 'adresse discret' }, shortAddress(site)) : null,
    el('p', { class: 'erreur-message' }, message),
    el('p', {}, known ? t.nextStep[error.code] : t.fallbackNext),
    retryButton(error.code),
    addressForm(site),
    el('p', {}, el('a', { href: homePath + exampleQuery }, t.seeExample)),
  );
}

function retryButton(code) {
  if (!RETRY.includes(code)) return null;
  const button = el('button', { class: 'bouton bouton-clair', type: 'button' }, texts().error.retry);
  button.addEventListener('click', () => location.reload());
  return el('div', { class: 'actions' }, button);
}

function addressForm(site) {
  const { error: t, homePath } = texts();
  return el('form', { class: 'demande', action: homePath, method: 'get' },
    el('label', { for: 'autre-site' }, t.formLabel),
    el('div', { class: 'demande-ligne' },
      el('input', {
        id: 'autre-site', name: 'site', type: 'text', inputmode: 'url', autocomplete: 'url',
        autocapitalize: 'none', spellcheck: 'false', maxlength: '2000', required: '', value: site,
      }),
      el('button', { class: 'bouton', type: 'submit' }, t.submit),
    ),
  );
}
