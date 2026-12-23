// Error screen: the message of the API as is, then what to do next.
import { advice, currentLang, el, texts } from './dom.js';
import { shortAddress } from './format.js';

const RETRY = ['UNREACHABLE', 'TIMEOUT', 'HTTP_ERROR', 'REFUSED', 'SERVER_ERROR', 'OFFLINE'];

// These websites may only be turning away our server: the command line often gets through.
const TRY_LOCALLY = ['REFUSED', 'HTTP_ERROR'];
// The address may come from a link made by someone else, and the command is meant to be pasted
// in a terminal: only harmless characters are allowed, otherwise no command is shown.
const SAFE_ADDRESS = /^(?:https?:\/\/)?[a-z0-9][a-z0-9.-]*(?:\/[a-z0-9._\/-]*)?$/i;

export function errorView(error, site = '') {
  const { error: t, homePath, exampleQuery } = texts();
  const known = error.code in t.nextStep;
  const message = known ? error.message : t.fallbackMessage;

  return el('section', { class: 'feuille message erreur' },
    el('h1', { tabindex: '-1' }, t.title),
    site ? el('p', { class: 'adresse discret' }, shortAddress(site)) : null,
    el('p', { class: 'erreur-message' }, message),
    el('p', {}, known ? t.nextStep[error.code] : t.fallbackNext),
    ...localCommand(error.code, site.trim()),
    retryButton(error.code),
    addressForm(site),
    el('p', {}, el('a', { href: homePath + exampleQuery }, t.seeExample)),
  );
}

function localCommand(code, site) {
  if (!TRY_LOCALLY.includes(code) || !SAFE_ADDRESS.test(site)) return [];
  const lang = currentLang() === 'en' ? '' : ` --lang ${currentLang()}`;
  return [
    el('p', {}, texts().error.tryLocally),
    el('pre', { class: 'commande', tabindex: '0' }, ...advice(`\`npx github:lincyexe/constat ${site}${lang}\``).slice(1, 2)),
  ];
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
