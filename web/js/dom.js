// Petites aides pour fabriquer la page sans jamais utiliser innerHTML.
import { TEXTES, normalizeLang } from './textes.js';

const SVG = 'http://www.w3.org/2000/svg';

// Dans le navigateur : la page et sa langue. Dans Node, le rapport HTML autonome
// fournit un document de remplacement (lib/html-report/document.js).
let page = globalThis.document;
let lang = normalizeLang(page?.documentElement.lang);

export function renderWith(otherPage, otherLang, render) {
  const previous = [page, lang];
  [page, lang] = [otherPage, normalizeLang(otherLang)];
  try {
    return render();
  } finally {
    [page, lang] = previous;
  }
}

export function currentLang() {
  return lang;
}

export function texts() {
  return TEXTES[lang];
}

// el('p', { class: 'verdict' }, 'Bonjour', autreElement)
// Le texte est toujours ajouté comme du texte : un rapport ne peut pas glisser de HTML ici.
export function el(tag, attributes = {}, ...children) {
  return fill(page.createElement(tag), attributes, children);
}

export function svg(tag, attributes = {}, ...children) {
  return fill(page.createElementNS(SVG, tag), attributes, children);
}

function fill(node, attributes, children) {
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'object' ? child : textNode(child));
  }
  return node;
}

function textNode(value) {
  const node = page.createTextNode('');
  node.textContent = typography(String(value));
  return node;
}

// Un conseil peut contenir du code entre accents graves : « ajoutez `<h1>Titre</h1>` ».
// Le code garde ses guillemets droits, pour pouvoir être copié tel quel.
export function advice(text) {
  return text.split('`').map((part, index) => {
    if (index % 2 === 0) return part;
    const code = page.createTextNode('');
    code.textContent = part;
    return el('code', {}, code);
  });
}

// Typographie fine : règles françaises en français, apostrophes et guillemets courbes en anglais.
export function typography(text) {
  if (lang === 'en') {
    return text
      .replace(/(\p{L})'(?=[\p{L}\d])/gu, '$1’')
      .replace(/(\p{L})'(?=[\s.,;:!?)]|$)/gu, '$1’')
      .replace(/(^|[\s(\[—–])"(?=\S)/g, '$1“')
      .replace(/"/g, '”');
  }
  return text
    .replace(/(\p{L})'(?=[\p{L}\d«])/gu, '$1’')
    .replace(/ ([:;!?»])/g, '\u00a0$1')
    .replace(/« /g, '«\u00a0')
    .replace(/(\d) (?=\d{3}\b|Mo\b|Ko\b|ms\b|s\b|%)/g, '$1\u00a0');
}

// Un trait de stylo défini dans index.html : coche, croix, barre, question ou cercle.
export function stroke(name, className = 'trait') {
  return svg('svg', { class: className, 'aria-hidden': 'true' }, svg('use', { href: `#trait-${name}` }));
}

export function checkbox(name) {
  return el('span', { class: 'case' }, stroke(name));
}
