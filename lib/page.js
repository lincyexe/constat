// Transforme une chaîne HTML en faits bruts (Facts.html) et en liste de ressources à peser.
// Fonctions pures, sans réseau, testables directement dans Node.

import { parseHtml, decodeHtmlEntities } from "./html.js";
import {
  SPA_CONTAINER_IDS,
  CHALLENGE_IDS,
  CHALLENGE_TITLES,
  CONSENT_ID_MAP,
  scanUrlPatterns,
  scanInlineScriptPatterns,
  hasFrenchPhone,
  hasEmailAddress,
} from "./patterns.js";
import {
  isSpaceCode,
  hasNonWhitespace,
  cleanText,
  cut300,
  isIgnoredScheme,
  resolveUrl,
  resolveBaseUrl,
  parseSrcsetUrls,
  hasDimensionAttr,
  joinTextRange,
  summarizeInteractive,
  collectMixedAndResources,
} from "./page-helpers.js";

export { resolveUrl, cut300 };

const MAX_VISIBLE_COUNT = 5000;
const MAX_HEADING_LEVELS = 200;
const MAX_H1_COUNT = 20;
const MAX_ID_TEXTS = 5000;
const MAX_INLINE_SCRIPT_SCAN = 32768;
const MAX_ID_STACK_REWIND = 8;

const NON_FIELD_INPUT_TYPES = new Set(["hidden", "submit", "button", "reset", "image"]);
const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img",
  "input", "link", "meta", "param", "source", "track", "wbr",
]);
const HEAD_ONLY_TAGS = new Set([
  "html", "head", "title", "base", "link", "meta", "style", "script", "noscript", "template",
]);
// Seuls ces attributs sont utiles à l'analyse : class, style, d, data-*, etc. sont ignorés.
const WANTED_ATTRS = new Set([
  "id", "lang", "href", "name", "property", "content", "rel",
  "alt", "width", "height", "src", "srcset", "for", "type",
  "aria-label", "aria-labelledby", "aria-hidden", "title", "data", "poster",
  "data-reactroot", "ng-app", "data-v-app",
]);

function createInitialState() {
  return {
    lang: null, baseHrefRaw: null, inHead: false, inBody: false,
    titleCount: 0, firstTitle: "", capturingFirstTitle: false,
    description: null, viewport: null, canonicalRaw: null, robotsMetaList: [],
    generator: null, generatorHint: null,
    og: { title: null, description: null, imageRaw: null },
    faviconRaw: null, faviconPriority: 0,
    h1: [], activeH1: null, headingLevels: [],
    textLength: 0, lastCharWasSpace: true,
    phone: false, email: false, form: false,
    images: { total: 0, missingAlt: 0, withoutDimensions: 0 },
    links: [], linkStack: [], buttons: [], buttonStack: [],
    fields: [], labelStack: [], labelForIds: new Set(),
    idElements: new Map(), idStack: [],
    rawResources: [], rawMixedCandidates: [],
    trackers: new Set(), consentTool: null,
    hasAppContainer: false, hasAppScript: false,
    challengeDetected: false, scriptExecutable: false,
  };
}

function handleMetaTag(attrs, state) {
  if (attrs.isEmpty) return;
  const name = (attrs.get("name") || "").trim().toLowerCase();
  const prop = (attrs.get("property") || "").trim().toLowerCase();
  const rawContent = attrs.get("content");
  const content = cleanText(rawContent);
  if (!content) return;

  if (name === "description" && !state.description) state.description = cut300(content);
  else if (name === "viewport" && !state.viewport) state.viewport = cut300(content);
  else if (name === "robots" || name === "googlebot") state.robotsMetaList.push(content);
  else if (name === "generator" && !state.generator) state.generator = cut300(content);

  const ogKey = prop || name;
  if (ogKey === "og:title" && !state.og.title) state.og.title = cut300(content);
  else if (ogKey === "og:description" && !state.og.description) state.og.description = cut300(content);
  else if (ogKey === "og:image" && !state.og.imageRaw) state.og.imageRaw = (rawContent || "").trim();
}

function handleLinkTag(attrs, state) {
  if (attrs.isEmpty) return;
  const href = (attrs.get("href") || "").trim();
  if (!href) return;
  const rels = (attrs.get("rel") || "").toLowerCase().split(/\s+/).filter(Boolean);
  scanUrlPatterns(href, state);

  if (rels.includes("canonical") && !state.canonicalRaw) state.canonicalRaw = href;
  if (rels.includes("icon") && state.faviconPriority < 2) {
    state.faviconRaw = href;
    state.faviconPriority = 2;
  } else if (rels.includes("apple-touch-icon") && state.faviconPriority < 1) {
    state.faviconRaw = href;
    state.faviconPriority = 1;
  }
  if (rels.includes("stylesheet")) {
    state.rawResources.push({ raw: href, type: "style" });
    state.rawMixedCandidates.push(href);
  } else if (rels.includes("preload") || rels.includes("modulepreload")) {
    state.rawMixedCandidates.push(href);
  }
}

function handleImgTag(attrs, state) {
  state.images.total += 1;
  if (!attrs.has("alt")) {
    state.images.missingAlt += 1;
  } else if (
    state.linkStack.length > 0 ||
    state.buttonStack.length > 0 ||
    state.labelStack.length > 0 ||
    state.activeH1
  ) {
    const alt = cleanText(attrs.get("alt"));
    if (alt) {
      const topLink = state.linkStack[state.linkStack.length - 1];
      if (topLink && !topLink.imgAlt) topLink.imgAlt = alt;
      const topBtn = state.buttonStack[state.buttonStack.length - 1];
      if (topBtn && !topBtn.imgAlt) topBtn.imgAlt = alt;
      const topLbl = state.labelStack[state.labelStack.length - 1];
      if (topLbl) topLbl.hasContent = true;
      if (state.activeH1 && !state.activeH1.imgAlt) state.activeH1.imgAlt = alt;
    }
  }

  if (!hasDimensionAttr(attrs.get("width")) || !hasDimensionAttr(attrs.get("height"))) {
    state.images.withoutDimensions += 1;
  }

  const src = (attrs.get("src") || "").trim();
  const srcset = (attrs.get("srcset") || "").trim();
  const srcsetUrls = srcset ? parseSrcsetUrls(srcset) : [];

  if (src && !isIgnoredScheme(src)) {
    state.rawResources.push({ raw: src, type: "image" });
    state.rawMixedCandidates.push(src);
    scanUrlPatterns(src, state);
  } else if (srcsetUrls.length > 0) {
    state.rawResources.push({ raw: srcsetUrls[0], type: "image" });
  }
  for (const u of srcsetUrls) state.rawMixedCandidates.push(u);
}

function handleAnchorTag(attrs, state, visibleTexts, selfClosing) {
  if (!attrs.has("href")) return;
  const rawHref = (attrs.get("href") || "").trim();
  const lowerHref = rawHref.toLowerCase();
  if (lowerHref.startsWith("tel:")) {
    let digits = 0;
    for (let i = 4; i < rawHref.length; i++) {
      const c = rawHref.charCodeAt(i);
      if (c >= 48 && c <= 57) digits += 1;
    }
    if (digits >= 4) state.phone = true;
  } else if (lowerHref.startsWith("mailto:") && rawHref.includes("@")) {
    state.email = true;
  }
  const entry = {
    rawHref,
    hidden: attrs.get("aria-hidden") === "true",
    startIdx: visibleTexts.length,
    endIdx: selfClosing ? visibleTexts.length : -1,
    ariaLabel: cleanText(attrs.get("aria-label")),
    labelledBy: (attrs.get("aria-labelledby") || "").trim(),
    title: cleanText(attrs.get("title")),
    imgAlt: "",
  };
  state.links.push(entry);
  if (!selfClosing) state.linkStack.push(entry);
}

function recordCommonAttrs(tag, attrs, isVoid, state, visibleTexts) {
  let id = "";
  if (!attrs.isEmpty) {
    const rawId = attrs.get("id");
    if (rawId) {
      id = rawId.trim();
      if (id) {
        const lowerId = id.toLowerCase();
        if (!state.hasAppContainer && SPA_CONTAINER_IDS.has(lowerId)) state.hasAppContainer = true;
        if (!state.challengeDetected && CHALLENGE_IDS.has(lowerId)) state.challengeDetected = true;
        if (!state.consentTool && CONSENT_ID_MAP.has(lowerId)) {
          state.consentTool = CONSENT_ID_MAP.get(lowerId);
        }
        if (state.idElements.size < MAX_ID_TEXTS && !state.idElements.has(id)) {
          const rawLabel = attrs.get("aria-label");
          const entry = {
            tag,
            directLabel: rawLabel ? cleanText(rawLabel) : "",
            startIdx: visibleTexts.length,
            endIdx: isVoid ? visibleTexts.length : -1,
          };
          state.idElements.set(id, entry);
          if (!isVoid) state.idStack.push(entry);
        }
      }
    }
    if (
      !state.hasAppContainer &&
      (attrs.has("data-reactroot") || attrs.has("ng-app") || attrs.has("data-v-app"))
    ) {
      state.hasAppContainer = true;
    }
  }
  if (!state.hasAppContainer && tag === "app-root") state.hasAppContainer = true;
  return id;
}

/**
 * Extrait les faits HTML et la liste des ressources d'une page à partir de son code HTML.
 * Note : `textLength` compte exactement le texte visible jusqu'à 5 000 caractères puis s'arrête
 * (au-delà, la valeur plafonne à 5 000 : suffisant pour détecter les pages vides/JS ou anti-robot).
 *
 * @param {string} html
 * @param {{ finalUrl: string, xRobotsTag?: string | null, bytes?: number, truncated?: boolean }} meta
 * @returns {{ html: object, resources: Array<{ url: string, type: string }>, refused: boolean }}
 */
export function extractPageFacts(html, meta) {
  const finalUrl = meta.finalUrl;
  const xRobotsTag = meta.xRobotsTag ?? null;
  const bytes = meta.bytes ?? html.length;
  const truncated = Boolean(meta.truncated);
  const visibleTexts = [];
  const state = createInitialState();

  function finalizeH1() {
    if (!state.activeH1) return;
    const text =
      joinTextRange(visibleTexts, state.activeH1.startIdx, visibleTexts.length) ||
      state.activeH1.imgAlt;
    if (text && state.h1.length < MAX_H1_COUNT) state.h1.push(cut300(text));
    state.activeH1 = null;
  }

  function onOpenTag(tag, attrs, selfClosing) {
    const isVoid = selfClosing || VOID_TAGS.has(tag);
    if (state.inHead && !HEAD_ONLY_TAGS.has(tag)) state.inHead = false;
    const id = recordCommonAttrs(tag, attrs, isVoid, state, visibleTexts);

    switch (tag) {
      case "html":
        if (!state.lang && !attrs.isEmpty) {
          const lang = cleanText(attrs.get("lang"));
          if (lang) state.lang = cut300(lang);
        }
        break;
      case "head":
        if (!state.inBody) state.inHead = true;
        break;
      case "body":
        state.inBody = true;
        state.inHead = false;
        break;
      case "base":
        if (!state.baseHrefRaw && !attrs.isEmpty) {
          const href = (attrs.get("href") || "").trim();
          if (href) state.baseHrefRaw = href;
        }
        break;
      case "title":
        if (!state.inBody) {
          state.titleCount += 1;
          state.capturingFirstTitle = state.titleCount === 1;
        } else {
          state.capturingFirstTitle = false;
        }
        break;
      case "meta":
        handleMetaTag(attrs, state);
        break;
      case "link":
        handleLinkTag(attrs, state);
        break;
      case "h1": case "h2": case "h3": case "h4": case "h5": case "h6": {
        const level = tag.charCodeAt(1) - 48;
        finalizeH1(); // un titre ouvert se ferme quand un autre commence
        if (state.headingLevels.length < MAX_HEADING_LEVELS) state.headingLevels.push(level);
        if (level === 1 && state.h1.length < MAX_H1_COUNT) {
          state.activeH1 = { startIdx: visibleTexts.length, imgAlt: "" };
        }
        break;
      }
      case "img":
        handleImgTag(attrs, state);
        break;
      case "source": {
        if (attrs.isEmpty) break;
        const src = (attrs.get("src") || "").trim();
        const srcset = (attrs.get("srcset") || "").trim();
        if (src && !isIgnoredScheme(src)) state.rawMixedCandidates.push(src);
        if (srcset) for (const u of parseSrcsetUrls(srcset)) state.rawMixedCandidates.push(u);
        break;
      }
      case "a":
        handleAnchorTag(attrs, state, visibleTexts, selfClosing);
        break;
      case "button": {
        const entry = {
          hidden: attrs.get("aria-hidden") === "true",
          startIdx: visibleTexts.length,
          endIdx: selfClosing ? visibleTexts.length : -1,
          ariaLabel: cleanText(attrs.get("aria-label")),
          labelledBy: (attrs.get("aria-labelledby") || "").trim(),
          title: cleanText(attrs.get("title")),
          imgAlt: "",
        };
        state.buttons.push(entry);
        if (!selfClosing) state.buttonStack.push(entry);
        break;
      }
      case "label": {
        const entry = {
          forId: (attrs.get("for") || "").trim(),
          hasContent: Boolean(cleanText(attrs.get("aria-label"))),
        };
        if (selfClosing) {
          if (entry.forId && entry.hasContent) state.labelForIds.add(entry.forId);
        } else {
          state.labelStack.push(entry);
        }
        break;
      }
      case "input": case "textarea": case "select": {
        if (tag === "textarea") state.form = true;
        if (tag === "input" && NON_FIELD_INPUT_TYPES.has((attrs.get("type") || "text").trim().toLowerCase())) break;
        state.fields.push({
          id,
          hasDirectLabel: Boolean(cleanText(attrs.get("aria-label")) || cleanText(attrs.get("title"))),
          labelledBy: (attrs.get("aria-labelledby") || "").trim(),
          wrappingLabel: state.labelStack[state.labelStack.length - 1] || null,
        });
        break;
      }
      case "script": {
        const src = (attrs.get("src") || "").trim();
        const type = (attrs.get("type") || "").trim().toLowerCase();
        if (src && !isIgnoredScheme(src)) {
          state.rawResources.push({ raw: src, type: "script" });
          state.rawMixedCandidates.push(src);
          scanUrlPatterns(src, state);
          state.hasAppScript = true;
        }
        if (type === "module") state.hasAppScript = true;
        state.scriptExecutable = !type || type === "module" || type.includes("javascript");
        break;
      }
      case "iframe": case "video": case "audio": case "embed": case "object": {
        if (attrs.isEmpty) break;
        const attrList = tag === "object" ? ["data"] : tag === "video" ? ["src", "poster"] : ["src"];
        for (const attr of attrList) {
          const val = (attrs.get(attr) || "").trim();
          if (val && !isIgnoredScheme(val)) {
            state.rawMixedCandidates.push(val);
            scanUrlPatterns(val, state);
          }
        }
        break;
      }
    }
  }

  function onCloseTag(tag) {
    if (tag === "head") state.inHead = false;
    else if (/^h[1-6]$/.test(tag)) finalizeH1(); // comme un navigateur : </h2> ferme aussi un <h1>
    else if (tag === "a" && state.linkStack.length > 0) state.linkStack.pop().endIdx = visibleTexts.length;
    else if (tag === "button" && state.buttonStack.length > 0) state.buttonStack.pop().endIdx = visibleTexts.length;
    else if (tag === "label" && state.labelStack.length > 0) {
      const lbl = state.labelStack.pop();
      if (lbl.forId && lbl.hasContent) state.labelForIds.add(lbl.forId);
    }

    const idLen = state.idStack.length;
    if (idLen > 0) {
      const floor = Math.max(0, idLen - MAX_ID_STACK_REWIND);
      for (let i = idLen - 1; i >= floor; i--) {
        if (state.idStack[i].tag === tag) {
          for (let j = idLen - 1; j >= i; j--) state.idStack.pop().endIdx = visibleTexts.length;
          break;
        }
      }
    }
  }

  function onText(rawText) {
    if (state.inHead || !rawText) return;
    if (
      state.linkStack.length > 0 ||
      state.buttonStack.length > 0 ||
      state.activeH1 ||
      state.idStack.length > 0 ||
      hasNonWhitespace(rawText)
    ) {
      visibleTexts.push(rawText);
    }
    if (state.labelStack.length > 0) {
      const topLbl = state.labelStack[state.labelStack.length - 1];
      if (!topLbl.hasContent && hasNonWhitespace(rawText)) topLbl.hasContent = true;
    }
    if (state.textLength < MAX_VISIBLE_COUNT) {
      const text = rawText.includes("&") ? decodeHtmlEntities(rawText) : rawText;
      for (let i = 0; i < text.length; i++) {
        if (isSpaceCode(text.charCodeAt(i))) {
          if (!state.lastCharWasSpace && state.textLength > 0) {
            state.textLength += 1;
            state.lastCharWasSpace = true;
          }
        } else {
          state.textLength += 1;
          state.lastCharWasSpace = false;
        }
        if (state.textLength >= MAX_VISIBLE_COUNT) break;
      }
    }
  }

  function onRawText(tag, rawText) {
    if (tag === "title" && state.capturingFirstTitle) {
      state.firstTitle = cleanText(rawText.slice(0, 1000));
      state.capturingFirstTitle = false;
    } else if (tag === "script" && state.scriptExecutable) {
      const snippet = rawText.length > MAX_INLINE_SCRIPT_SCAN ? rawText.slice(0, MAX_INLINE_SCRIPT_SCAN) : rawText;
      if (snippet.length > 50) state.hasAppScript = true;
      scanInlineScriptPatterns(snippet, state);
    }
  }

  parseHtml(html, { onOpenTag, onCloseTag, onText, onRawText }, { wantedAttrs: WANTED_ATTRS });

  // Finalise les balises éventuellement non fermées.
  const endPos = visibleTexts.length;
  finalizeH1();
  for (const link of state.linkStack) link.endIdx = endPos;
  for (const btn of state.buttonStack) btn.endIdx = endPos;
  for (const entry of state.idStack) entry.endIdx = endPos;
  for (const lbl of state.labelStack) {
    if (lbl.forId && lbl.hasContent) state.labelForIds.add(lbl.forId);
  }
  if (state.lastCharWasSpace && state.textLength > 0 && state.textLength < MAX_VISIBLE_COUNT) {
    state.textLength -= 1;
  }

  const lowerTitle = state.firstTitle.toLowerCase();
  const refused =
    state.challengeDetected ||
    (state.textLength < 1000 && CHALLENGE_TITLES.some((t) => lowerTitle.includes(t)));

  const { baseUrl, baseOrigin } = resolveBaseUrl(finalUrl, state.baseHrefRaw);
  const interactive = summarizeInteractive(state, visibleTexts, baseUrl, baseOrigin);

  if ((!state.phone || !state.email) && visibleTexts.length > 0) {
    const joined = visibleTexts.join(" ");
    const fullVisible = joined.includes("&nbsp;") ? joined.replaceAll("&nbsp;", " ") : joined;
    if (!state.phone) state.phone = hasFrenchPhone(fullVisible);
    if (!state.email) state.email = hasEmailAddress(fullVisible);
  }

  const { mixedContent, resources } = collectMixedAndResources(state, finalUrl, baseUrl, baseOrigin);

  if (xRobotsTag && xRobotsTag.trim()) state.robotsMetaList.push(xRobotsTag.trim());
  const robotsMeta = state.robotsMetaList.length > 0 ? cut300(state.robotsMetaList.join(", ")) : null;
  const canonical = state.canonicalRaw
    ? cut300(resolveUrl(state.canonicalRaw, baseUrl, baseOrigin) || state.canonicalRaw)
    : null;
  const favicon = state.faviconRaw
    ? cut300(
        state.faviconRaw.toLowerCase().startsWith("data:")
          ? state.faviconRaw
          : resolveUrl(state.faviconRaw, baseUrl, baseOrigin) || state.faviconRaw,
      )
    : null;
  const ogImage = state.og.imageRaw
    ? cut300(resolveUrl(state.og.imageRaw, baseUrl, baseOrigin) || state.og.imageRaw)
    : null;
  const jsRendered =
    state.hasAppContainer &&
    state.hasAppScript &&
    (state.textLength < 50 || (state.textLength < 150 && state.headingLevels.length === 0));

  return {
    refused,
    html: {
      bytes, truncated, lang: state.lang,
      title: state.firstTitle ? cut300(state.firstTitle) : null,
      titleCount: state.titleCount,
      description: state.description, viewport: state.viewport, canonical, robotsMeta,
      h1: state.h1, headingLevels: state.headingLevels,
      og: { title: state.og.title, description: state.og.description, image: ogImage },
      favicon, textLength: state.textLength, images: state.images,
      links: { total: state.links.length, withoutName: interactive.linksWithoutName },
      buttons: { total: state.buttons.length, withoutName: interactive.buttonsWithoutName },
      fields: { total: state.fields.length, withoutLabel: interactive.fieldsWithoutLabel },
      mixedContent,
      legalLink: interactive.legalLink, privacyLink: interactive.privacyLink, contactLink: interactive.contactLink,
      phone: state.phone, email: state.email, form: state.form,
      trackers: Array.from(state.trackers), consentTool: state.consentTool,
      generator: state.generator || state.generatorHint || null, jsRendered,
    },
    resources,
  };
}
