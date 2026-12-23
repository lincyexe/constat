// A tiny "document" for Node: only what the views of the website (web/js/) use.
// Every text and attribute is escaped on output: there is no way to insert raw HTML.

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
    if (!NAME.test(tag)) throw new Error(`Invalid tag: ${tag}`);
    this.#tag = tag;
  }

  setAttribute(name, value) {
    // "on..." would be code, and a link may only lead to the web or inside the page.
    if (!NAME.test(name) || /^on/i.test(name)) throw new Error(`Refused attribute: ${name}`);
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
