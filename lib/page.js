// Transforme une chaîne HTML en faits bruts (Facts.html) et en liste de ressources à peser.
// Fonctions pures, sans réseau, testables directement dans Node.

import { parseHtml, decodeHtmlEntities } from "./html.js";
import {
  CHALLENGE_TITLES,
  scanUrlPatterns,
  scanInlineScriptPatterns,
  hasEmailAddress,
} from "./patterns.js";
import { hasPhone } from "./phone.js";
import {
  isSpaceCode,
  hasNonWhitespace,
  cleanText,
  cleanUrlAttr,
  cut300,
  isIgnoredScheme,
  resolveUrl,
  resolveBaseUrl,
  parseSrcsetUrls,
  joinTextRange,
  summarizeInteractive,
  collectMixedAndResources,
  extractGoogleRobotsDirectives,
} from "./page-helpers.js";
import {
  propagateChildLabel,
  handleMetaTag,
  handleLinkTag,
  handleImgTag,
  handleAnchorTag,
  recordCommonAttrs,
} from "./page-tags.js";

export { resolveUrl, cut300 };

const MAX_VISIBLE_COUNT = 5000;
const MAX_HEADING_LEVELS = 200;
const MAX_H1_COUNT = 20;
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
  "id", "lang", "xml:lang", "href", "name", "property", "content", "rel",
  "alt", "width", "height", "src", "srcset", "for", "type",
  "aria-label", "aria-labelledby", "aria-hidden", "title", "data", "poster",
  "data-reactroot", "ng-app", "data-v-app",
]);

function createInitialState() {
  return {
    lang: null, baseHrefRaw: null, inHead: false, inBody: false,
    svgDepth: 0, capturingSvgTitle: false,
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
  const isXhtml = Boolean(meta.isXhtml);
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
    if (!state.inBody && !HEAD_ONLY_TAGS.has(tag)) {
      state.inHead = false;
      state.inBody = true;
    }
    const id = recordCommonAttrs(tag, attrs, isVoid, state, visibleTexts);

    // Remonte l'aria-label d'un enfant icône (<svg>, <i>, <span>…) vers le lien/bouton/H1 parent.
    if (
      !attrs.isEmpty &&
      tag !== "a" &&
      tag !== "button" &&
      tag !== "label" &&
      tag !== "img" &&
      (state.linkStack.length > 0 || state.buttonStack.length > 0 || state.labelStack.length > 0 || state.activeH1) &&
      attrs.get("aria-hidden") !== "true"
    ) {
      const childAria = attrs.get("aria-label");
      if (childAria) propagateChildLabel(state, cleanText(childAria), false);
    }

    switch (tag) {
      case "html":
        if (!state.lang && !attrs.isEmpty) {
          const lang = cleanText(attrs.get("lang") || attrs.get("xml:lang"));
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
      case "svg":
        if (!selfClosing) state.svgDepth += 1;
        break;
      case "base":
        if (!state.baseHrefRaw && !attrs.isEmpty) {
          const href = cleanUrlAttr(attrs.get("href"));
          if (href) state.baseHrefRaw = href;
        }
        break;
      case "title":
        if (state.svgDepth > 0) {
          state.capturingSvgTitle = true;
          state.capturingFirstTitle = false;
        } else if (!state.inBody) {
          state.titleCount += 1;
          state.capturingFirstTitle = state.titleCount === 1;
          state.capturingSvgTitle = false;
        } else {
          state.capturingFirstTitle = false;
          state.capturingSvgTitle = false;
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
        const src = cleanUrlAttr(attrs.get("src"));
        const srcset = cleanUrlAttr(attrs.get("srcset"));
        if (src && !isIgnoredScheme(src)) state.rawMixedCandidates.push(src);
        if (srcset) for (const u of parseSrcsetUrls(srcset)) state.rawMixedCandidates.push(u);
        break;
      }
      case "a":
        handleAnchorTag(attrs, state, visibleTexts, isXhtml && selfClosing);
        break;
      case "button": {
        if (state.buttonStack.length > 0) state.buttonStack.pop().endIdx = visibleTexts.length;
        const btnSelfClosed = isXhtml && selfClosing;
        const entry = {
          hidden: attrs.get("aria-hidden") === "true",
          startIdx: visibleTexts.length,
          endIdx: btnSelfClosed ? visibleTexts.length : -1,
          ariaLabel: cleanText(attrs.get("aria-label")),
          labelledBy: (attrs.get("aria-labelledby") || "").trim(),
          title: cleanText(attrs.get("title")),
          imgAlt: "",
          childLabel: "",
        };
        state.buttons.push(entry);
        if (!btnSelfClosed) state.buttonStack.push(entry);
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
        const src = cleanUrlAttr(attrs.get("src"));
        const type = (attrs.get("type") || "").trim().toLowerCase();
        state.scriptExecutable = !type || type === "module" || type.includes("javascript");
        if (state.scriptExecutable) {
          if (src && !isIgnoredScheme(src)) {
            state.rawResources.push({ raw: src, type: "script" });
            state.rawMixedCandidates.push(src);
            scanUrlPatterns(src, state);
            state.hasAppScript = true;
          }
          if (type === "module") state.hasAppScript = true;
        }
        break;
      }
      case "iframe": case "video": case "audio": case "embed": case "object": {
        if (attrs.isEmpty) break;
        const attrList = tag === "object" ? ["data"] : tag === "video" ? ["src", "poster"] : ["src"];
        for (const attr of attrList) {
          const val = cleanUrlAttr(attrs.get(attr));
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
    else if (tag === "svg" && state.svgDepth > 0) state.svgDepth -= 1;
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
    if (tag === "title" && state.capturingSvgTitle) {
      state.capturingSvgTitle = false;
      propagateChildLabel(state, cleanText(rawText.slice(0, 300)), false);
    } else if (tag === "title" && state.capturingFirstTitle) {
      state.firstTitle = cleanText(rawText.slice(0, 1000));
      state.capturingFirstTitle = false;
    } else if (tag === "script" && state.scriptExecutable) {
      const snippet = rawText.length > MAX_INLINE_SCRIPT_SCAN ? rawText.slice(0, MAX_INLINE_SCRIPT_SCAN) : rawText;
      if (snippet.length > 50) state.hasAppScript = true;
      scanInlineScriptPatterns(snippet, state);
    }
  }

  parseHtml(html, { onOpenTag, onCloseTag, onText, onRawText }, {
    wantedAttrs: WANTED_ATTRS,
    xmlSelfClosing: isXhtml,
  });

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
    if (!state.phone) state.phone = hasPhone(joined);
    if (!state.email) state.email = hasEmailAddress(joined);
    if ((!state.phone || !state.email) && joined.includes("&")) {
      const decoded = joined
        .replace(/&(?:nbsp|thinsp);|&#(?:160|8239|x0*a0|x202f);/gi, " ")
        .replace(/&#(?:64|x0*40);/gi, "@");
      if (!state.phone) state.phone = hasPhone(decoded);
      if (!state.email) state.email = hasEmailAddress(decoded);
    }
  }

  const { mixedContent, resources } = collectMixedAndResources(state, finalUrl, baseUrl, baseOrigin);

  const relevantXRobots = extractGoogleRobotsDirectives(xRobotsTag);
  if (relevantXRobots) state.robotsMetaList.push(relevantXRobots);
  let robotsMeta = null;
  if (state.robotsMetaList.length > 0) {
    const joinedRobots = state.robotsMetaList.join(", ");
    const clipped = cut300(joinedRobots);
    robotsMeta = /\bnoindex\b/i.test(joinedRobots) && !/\bnoindex\b/i.test(clipped)
      ? cut300(`noindex, ${clipped}`)
      : clipped;
  }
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
