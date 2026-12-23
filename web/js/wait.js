// Waiting screen. The server answers all at once: we say what it is doing,
// without pretending to know how far along it is.
import { checkbox, el, texts } from './dom.js';

export function waitView(site, onCancel) {
  const t = texts().wait;
  const seconds = el('span', {}, t.initialSeconds);
  const cancel = el('button', { class: 'bouton bouton-clair', type: 'button' }, t.cancel);
  cancel.addEventListener('click', onCancel);

  const start = Date.now();
  const timer = setInterval(() => {
    seconds.textContent = t.elapsed(Math.round((Date.now() - start) / 1000));
  }, 1000);

  const node = el('section', { class: 'feuille message attente' },
    el('h1', { tabindex: '-1' }, t.titlePrefix, el('span', { class: 'adresse' }, site)),
    el('ol', { class: 'etapes' },
      el('li', { class: 'etape-faite' }, checkbox('coche'), t.sent),
      el('li', { class: 'etape-en-cours' },
        el('span', { class: 'case' }),
        el('div', {},
          el('p', {}, t.runningPrefix, seconds),
          el('ul', {}, ...t.serverWork.map((work) => el('li', {}, work))),
        ),
      ),
      el('li', {}, el('span', { class: 'case' }), t.report),
    ),
    el('p', { class: 'discret' }, t.timeoutNote),
    el('div', { class: 'actions' }, cancel),
  );

  return { node, stop: () => clearInterval(timer) };
}
