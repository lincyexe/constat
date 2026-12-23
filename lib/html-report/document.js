// Un « document » minuscule pour Node : juste ce qu'utilisent les vues du site (web/js/).
// Tout texte et tout attribut est échappé à l'écriture : il n'existe aucun moyen d'y mettre du HTML brut.

const VOID_TAGS = new Set(["br", "hr", "img", "input", "link", "meta"]);
const URL_ATTRIBUTES = new Set(["href", "src", "action"]);
const SAFE_URL = /^(?:https?:\/\/|#)/i;
const NAME = /^[a-zA-Z][\w:-]*$/;

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

class TextNode {
  constructor(text) {
    this.textContent = text;
  }

  toString() {
    return escapeHtml(this.textContent);
  }
}

class Element {
  #tag;
  #attributes = new Map();
  #children = [];

  constructor(tag) {
    if (!NAME.test(tag)) throw new Error(`Balise invalide : ${tag}`);
    this.#tag = tag;
  }

  setAttribute(name, value) {
    // Un « on… » serait du code ; un lien ne peut mener que vers le web ou dans la page.
    if (!NAME.test(name) || /^on/i.test(name)) throw new Error(`Attribut refusé : ${name}`);
    if (URL_ATTRIBUTES.has(name) && !SAFE_URL.test(value)) return;
    this.#attributes.set(name, String(value));
  }

  append(...nodes) {
    this.#children.push(...nodes);
  }

  set open(value) {
    if (value) this.#attributes.set("open", "");
    else this.#attributes.delete("open");
  }

  toString() {
    const attributes = [...this.#attributes].map(([name, value]) => ` ${name}="${escapeHtml(value)}"`).join("");
    if (VOID_TAGS.has(this.#tag)) return `<${this.#tag}${attributes}>`;
    return `<${this.#tag}${attributes}>${this.#children.join("")}</${this.#tag}>`;
  }
}

export const nodeDocument = {
  createElement: (tag) => new Element(tag),
  createElementNS: (_namespace, tag) => new Element(tag),
  createTextNode: (text) => new TextNode(text),
};
