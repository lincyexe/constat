// Small helpers to build the page without ever using innerHTML.
import { TEXTS, normalizeLang } from './texts.js';

const SVG = 'http://www.w3.org/2000/svg';

// In the browser: the page and its language. In Node, the standalone HTML report
// provides a replacement document (lib/html-report/document.js).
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
  return TEXTS[lang];
}

// el('p', { class: 'verdict' }, 'Hello', otherElement)
// Text is always added as text: a report can't slip HTML in here.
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

// Advice may contain code between backticks: "add `<h1>Title</h1>`".
// Code keeps its straight quotes, so that it can be copied as is.
export function advice(text) {
  return text.split('`').map((part, index) => {
    if (index % 2 === 0) return part;
    const code = page.createTextNode('');
    code.textContent = part;
    return el('code', {}, code);
  });
}

// Fine typography: French rules in French, curly apostrophes and quotes in English.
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

// A pen stroke defined in index.html: check, cross, bar, question mark or circle.
export function stroke(name, className = 'trait') {
  return svg('svg', { class: className, 'aria-hidden': 'true' }, svg('use', { href: `#trait-${name}` }));
}

export function checkbox(name) {
  return el('span', { class: 'case' }, stroke(name));
}
