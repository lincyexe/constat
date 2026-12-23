// Petites aides pour fabriquer la page sans jamais utiliser innerHTML.
const SVG = 'http://www.w3.org/2000/svg';

// el('p', { class: 'verdict' }, 'Bonjour', autreElement)
// Le texte est toujours ajouté comme du texte : un rapport ne peut pas glisser de HTML ici.
export function el(tag, attributes = {}, ...children) {
  return fill(document.createElement(tag), attributes, children);
}

export function svg(tag, attributes = {}, ...children) {
  return fill(document.createElementNS(SVG, tag), attributes, children);
}

function fill(node, attributes, children) {
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  for (const child of children) {
    if (child === null) continue;
    node.append(child instanceof Node ? child : textNode(child));
  }
  return node;
}

function textNode(value) {
  const node = document.createTextNode('');
  node.textContent = typography(String(value));
  return node;
}

// Apostrophes courbes et espaces insécables : avant « : ; ! ? », dans les guillemets,
// entre un nombre et son unité.
export function typography(text) {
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
