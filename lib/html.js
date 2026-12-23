// Lecteur de balises HTML pur, en une seule passe sur une chaîne, en temps linéaire O(n).
// N'analyse les attributs qu'à la demande et avance avec indexOf dès que possible.

const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title", "noscript"]);

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë",
  agrave: "à", acirc: "â", auml: "ä", aelig: "æ",
  ccedil: "ç", icirc: "î", iuml: "ï",
  ocirc: "ô", ouml: "ö", oelig: "œ",
  ugrave: "ù", ucirc: "û", uuml: "ü",
  Eacute: "É", Egrave: "È", Ecirc: "Ê", Agrave: "À", Ccedil: "Ç", OElig: "Œ",
  rsquo: "’", lsquo: "‘", laquo: "«", raquo: "»",
  ndash: "–", mdash: "—", hellip: "…", euro: "€", copy: "©",
};

function isAsciiLetter(c) {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

function isHtmlSpace(c) {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 12;
}

/** Vérifie si `html` à `pos` correspond à `tag` (insensible à la casse) suivi d'un délimiteur. */
function matchesTagBoundary(html, pos, tag) {
  const len = tag.length;
  if (pos + len > html.length) return false;
  for (let i = 0; i < len; i++) {
    let c = html.charCodeAt(pos + i);
    if (c >= 65 && c <= 90) c += 32;
    if (c !== tag.charCodeAt(i)) return false;
  }
  if (pos + len === html.length) return true;
  const next = html.charCodeAt(pos + len);
  return isHtmlSpace(next) || next === 62 || next === 47;
}

/** Décode les entités HTML courantes (&amp;, &eacute;, &#39;, &#x27;, etc.). */
export function decodeHtmlEntities(str) {
  if (!str || !str.includes("&")) return str || "";
  return str.replace(/&(#x[0-9a-f]+|#\d+|[a-zA-Z]+);/gi, (full, entity) => {
    if (entity.charCodeAt(0) === 35) {
      const c1 = entity.charCodeAt(1);
      const cp =
        c1 === 120 || c1 === 88
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      if (Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff) {
        return String.fromCodePoint(cp);
      }
      return full;
    }
    return NAMED_ENTITIES[entity] ?? full;
  });
}

// Mémorise sans allocation si la dernière balise analysée par findStartTagEnd est auto-fermante.
let lastTagSelfClosing = false;

/**
 * Trouve le '>' fermant une balise ouvrante en ignorant les '>' dans les guillemets.
 * Avance de façon monotone (strictement O(n)). Renvoie -1 si coupée en fin de document.
 */
function findStartTagEnd(html, start, len) {
  let i = start;
  let trailingSlash = false;
  while (i < len) {
    const c = html.charCodeAt(i);
    if (c === 62) {
      lastTagSelfClosing = trailingSlash;
      return i;
    }
    if (isHtmlSpace(c)) {
      trailingSlash = false;
      i += 1;
      continue;
    }
    if (c === 47) {
      trailingSlash = true;
      i += 1;
      continue;
    }
    trailingSlash = false;
    while (i < len) {
      const ch = html.charCodeAt(i);
      if (ch === 62 || ch === 61 || ch === 47 || isHtmlSpace(ch)) break;
      i += 1;
    }
    while (i < len && isHtmlSpace(html.charCodeAt(i))) i += 1;
    if (i >= len) return -1;
    if (html.charCodeAt(i) !== 61) continue;

    i += 1;
    while (i < len && isHtmlSpace(html.charCodeAt(i))) i += 1;
    if (i >= len) return -1;

    const q = html.charCodeAt(i);
    if (q === 34 || q === 39) {
      const endQ = html.indexOf(q === 34 ? '"' : "'", i + 1);
      if (endQ === -1) return -1;
      i = endQ + 1;
    } else {
      while (i < len) {
        const ch = html.charCodeAt(i);
        if (ch === 62 || isHtmlSpace(ch)) break;
        i += 1;
      }
    }
  }
  return -1;
}

/** Lit les attributs entre `start` et `end` (le premier gagne en cas de doublon). */
function parseAttributesInto(html, start, end, targetMap, wantedAttrs) {
  targetMap.clear();
  let i = start;

  while (i < end) {
    while (i < end && (isHtmlSpace(html.charCodeAt(i)) || html.charCodeAt(i) === 47)) i += 1;
    if (i >= end) break;

    const nameStart = i;
    let hasUpper = false;
    while (i < end) {
      const c = html.charCodeAt(i);
      if (c === 61 || c === 47 || isHtmlSpace(c)) break;
      if (c >= 65 && c <= 90) hasUpper = true;
      i += 1;
    }
    if (i === nameStart) {
      i += 1;
      continue;
    }

    const rawName = html.slice(nameStart, i);
    const attrName = hasUpper ? rawName.toLowerCase() : rawName;
    const keep = (!wantedAttrs || wantedAttrs.has(attrName)) && !targetMap.has(attrName);

    while (i < end && isHtmlSpace(html.charCodeAt(i))) i += 1;
    if (i >= end || html.charCodeAt(i) !== 61) {
      if (keep) targetMap.set(attrName, "");
      continue;
    }

    i += 1;
    while (i < end && isHtmlSpace(html.charCodeAt(i))) i += 1;
    if (i >= end) {
      if (keep) targetMap.set(attrName, "");
      break;
    }

    const q = html.charCodeAt(i);
    if (q === 34 || q === 39) {
      const endQ = html.indexOf(q === 34 ? '"' : "'", i + 1);
      if (endQ === -1 || endQ > end) break;
      if (keep) targetMap.set(attrName, html.slice(i + 1, endQ));
      i = endQ + 1;
    } else {
      const valStart = i;
      while (i < end && !isHtmlSpace(html.charCodeAt(i))) i += 1;
      if (keep) targetMap.set(attrName, html.slice(valStart, i));
    }
  }
}

/** Accès paresseux aux attributs de la balise courante (réutilisé sans réallocation). */
function createAttrReader(wantedAttrs) {
  const map = new Map();
  let source = "";
  let rangeStart = 0;
  let rangeEnd = 0;
  let parsed = false;

  function ensureParsed() {
    if (parsed) return;
    parsed = true;
    if (rangeStart < rangeEnd) parseAttributesInto(source, rangeStart, rangeEnd, map, wantedAttrs);
    else map.clear();
  }

  return {
    reset(html, start, end) {
      source = html;
      rangeStart = start;
      rangeEnd = end;
      parsed = false;
    },
    get isEmpty() {
      return rangeStart >= rangeEnd;
    },
    has(name) {
      if (rangeStart >= rangeEnd) return false;
      ensureParsed();
      return map.has(name);
    },
    get(name) {
      if (rangeStart >= rangeEnd) return null;
      ensureParsed();
      const val = map.get(name);
      return val === undefined ? null : val;
    },
    toObject() {
      if (rangeStart >= rangeEnd) return {};
      ensureParsed();
      return Object.fromEntries(map);
    },
  };
}

function findRawTagEnd(html, tag, start, len) {
  let search = start;
  while (search < len) {
    const closeIdx = html.indexOf("</", search);
    if (closeIdx === -1) return null;
    if (matchesTagBoundary(html, closeIdx + 2, tag)) {
      const gt = html.indexOf(">", closeIdx + 2 + tag.length);
      return { contentEnd: closeIdx, afterTag: gt === -1 ? len : gt + 1 };
    }
    search = closeIdx + 2;
  }
  return null;
}

/**
 * Trouve </script> en gérant "</" isolé et "<!--" (y compris le double échappement HTML5).
 * Garde la position du prochain "-->" en cache pour rester strictement O(n).
 */
function findScriptEnd(html, start, len) {
  let search = start;
  let state = 0; // 0 = normal, 1 = échappé (après <!--), 2 = doublement échappé
  let nextCommentEnd = -2;

  while (search < len) {
    const lt = html.indexOf("<", search);
    if (lt === -1) return null;

    if (state !== 0 && nextCommentEnd !== -1) {
      if (nextCommentEnd < search) nextCommentEnd = html.indexOf("-->", search);
      if (nextCommentEnd !== -1 && nextCommentEnd < lt) {
        state = 0;
        search = nextCommentEnd + 3;
        continue;
      }
    }

    const c1 = html.charCodeAt(lt + 1);
    if (c1 === 47) {
      if (matchesTagBoundary(html, lt + 2, "script")) {
        if (state === 2) {
          state = 1;
          search = lt + 8;
          continue;
        }
        const gt = html.indexOf(">", lt + 8);
        return { contentEnd: lt, afterTag: gt === -1 ? len : gt + 1 };
      }
    } else if (c1 === 33 && state === 0) {
      if (html.charCodeAt(lt + 2) === 45 && html.charCodeAt(lt + 3) === 45) {
        state = 1;
        search = lt + 4;
        continue;
      }
    } else if (state === 1 && (c1 === 115 || c1 === 83)) {
      if (matchesTagBoundary(html, lt + 1, "script")) {
        state = 2;
        search = lt + 7;
        continue;
      }
    }
    search = lt + 1;
  }
  return null;
}

/** Ignore le contenu d'un <template> (y compris les <template> imbriqués). */
function skipTemplateContent(html, start, len) {
  let search = start;
  let depth = 1;

  while (search < len) {
    const lt = html.indexOf("<", search);
    if (lt === -1) return len;

    const c1 = html.charCodeAt(lt + 1);
    if (c1 === 47 && matchesTagBoundary(html, lt + 2, "template")) {
      const gt = html.indexOf(">", lt + 10);
      if (gt === -1) return len;
      depth -= 1;
      if (depth === 0) return gt + 1;
      search = gt + 1;
      continue;
    }
    if ((c1 === 116 || c1 === 84) && matchesTagBoundary(html, lt + 1, "template")) {
      const gt = findStartTagEnd(html, lt + 9, len);
      if (gt === -1) return len;
      depth += 1;
      search = gt + 1;
      continue;
    }
    if (c1 === 33 && html.charCodeAt(lt + 2) === 45 && html.charCodeAt(lt + 3) === 45) {
      const end = html.indexOf("-->", lt + 4);
      if (end === -1) return len;
      search = end + 3;
      continue;
    }
    search = lt + 1;
  }
  return len;
}

function skipBangMarkup(html, lt, len) {
  if (html.charCodeAt(lt + 2) === 45 && html.charCodeAt(lt + 3) === 45) {
    if (html.charCodeAt(lt + 4) === 62) return lt + 5;
    if (html.charCodeAt(lt + 4) === 45 && html.charCodeAt(lt + 5) === 62) return lt + 6;
    const end = html.indexOf("-->", lt + 4);
    return end === -1 ? len : end + 3;
  }
  if (html.charCodeAt(lt + 2) === 91 && html.slice(lt + 2, lt + 9).toUpperCase() === "[CDATA[") {
    const end = html.indexOf("]]>", lt + 9);
    return end === -1 ? len : end + 3;
  }
  const gt = html.indexOf(">", lt + 2);
  return gt === -1 ? len : gt + 1;
}

/**
 * Parcourt une chaîne HTML en une passe et appelle les gestionnaires fournis.
 * @param {string} html
 * @param {{
 *   onOpenTag?: (tag: string, attrs: ReturnType<typeof createAttrReader>, selfClosing: boolean) => void,
 *   onCloseTag?: (tag: string) => void,
 *   onText?: (text: string) => void,
 *   onRawText?: (tag: string, text: string) => void,
 * }} handlers
 * @param {{ wantedAttrs?: Set<string>, xmlSelfClosing?: boolean }} [options]
 */
export function parseHtml(html, handlers, options = {}) {
  if (typeof html !== "string" || html.length === 0) return;

  const { onOpenTag, onCloseTag, onText, onRawText } = handlers;
  const xmlSelfClosing = Boolean(options.xmlSelfClosing);
  const attrs = createAttrReader(options.wantedAttrs || null);
  const len = html.length;
  let pos = 0;
  let textStart = 0;

  function flushText(end) {
    if (onText && end > textStart) onText(html.slice(textStart, end));
  }

  while (pos < len) {
    const lt = html.indexOf("<", pos);
    if (lt === -1) {
      flushText(len);
      return;
    }

    const next = html.charCodeAt(lt + 1);

    if (isAsciiLetter(next)) {
      let nameEnd = lt + 2;
      let hasUpper = next <= 90;
      while (nameEnd < len) {
        const c = html.charCodeAt(nameEnd);
        if (c === 62 || c === 47 || isHtmlSpace(c)) break;
        if (c >= 65 && c <= 90) hasUpper = true;
        nameEnd += 1;
      }
      let gt;
      let selfClosing = false;
      if (nameEnd < len && html.charCodeAt(nameEnd) === 62) {
        gt = nameEnd;
      } else {
        gt = findStartTagEnd(html, nameEnd, len);
        if (gt === -1) {
          flushText(lt);
          return;
        }
        selfClosing = lastTagSelfClosing;
      }

      flushText(lt);
      const rawTag = html.slice(lt + 1, nameEnd);
      const tag = hasUpper ? rawTag.toLowerCase() : rawTag;

      if (tag === "template") {
        pos = skipTemplateContent(html, gt + 1, len);
        textStart = pos;
        continue;
      }
      if (tag === "noscript") {
        const end = findRawTagEnd(html, "noscript", gt + 1, len);
        pos = end ? end.afterTag : len;
        textStart = pos;
        continue;
      }

      if (onOpenTag) {
        attrs.reset(html, nameEnd, selfClosing ? gt - 1 : gt);
        onOpenTag(tag, attrs, selfClosing);
      }

      if (RAW_TEXT_TAGS.has(tag)) {
        // En XHTML (application/xhtml+xml), <script src="..." /> est réellement auto-fermant.
        if (xmlSelfClosing && selfClosing) {
          if (onCloseTag) onCloseTag(tag);
          pos = gt + 1;
          textStart = pos;
          continue;
        }
        const contentStart = gt + 1;
        const end =
          tag === "script"
            ? findScriptEnd(html, contentStart, len)
            : findRawTagEnd(html, tag, contentStart, len);
        const contentEnd = end ? end.contentEnd : len;
        if (onRawText && contentEnd > contentStart) {
          onRawText(tag, html.slice(contentStart, contentEnd));
        }
        if (end && onCloseTag) onCloseTag(tag);
        pos = end ? end.afterTag : len;
        textStart = pos;
        continue;
      }

      pos = gt + 1;
      textStart = pos;
      continue;
    }

    if (next === 47 /* / */) {
      flushText(lt);
      const c2 = html.charCodeAt(lt + 2);
      if (isAsciiLetter(c2)) {
        let nameEnd = lt + 3;
        let hasUpper = c2 <= 90;
        while (nameEnd < len) {
          const c = html.charCodeAt(nameEnd);
          if (c === 62 || c === 47 || isHtmlSpace(c)) break;
          if (c >= 65 && c <= 90) hasUpper = true;
          nameEnd += 1;
        }
        const gt =
          nameEnd < len && html.charCodeAt(nameEnd) === 62
            ? nameEnd
            : html.indexOf(">", nameEnd);
        if (gt === -1) return;
        if (onCloseTag) {
          const rawClose = html.slice(lt + 2, nameEnd);
          onCloseTag(hasUpper ? rawClose.toLowerCase() : rawClose);
        }
        pos = gt + 1;
        textStart = pos;
        continue;
      }
      const gt = html.indexOf(">", lt + 2);
      if (gt === -1) return;
      pos = gt + 1;
      textStart = pos;
      continue;
    }

    if (next === 33 /* ! */) {
      flushText(lt);
      pos = skipBangMarkup(html, lt, len);
      textStart = pos;
      continue;
    }

    if (next === 63 /* ? */) {
      flushText(lt);
      const gt = html.indexOf(">", lt + 2);
      if (gt === -1) return;
      pos = gt + 1;
      textStart = pos;
      continue;
    }

    // '<' isolé dans du texte : on poursuit sans couper le morceau de texte courant.
    pos = lt + 1;
  }

  flushText(len);
}
