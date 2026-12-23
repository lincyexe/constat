// Gestionnaires de balises HTML utilisés par lib/page.js pendant la passe d'analyse.

import {
  SPA_CONTAINER_IDS,
  CHALLENGE_IDS,
  CONSENT_ID_MAP,
  scanUrlPatterns,
} from "./patterns.js";
import {
  cleanText,
  cleanUrlAttr,
  cut300,
  isIgnoredScheme,
  parseSrcsetUrls,
  hasDimensionAttr,
} from "./page-helpers.js";

const MAX_ID_TEXTS = 5000;

export function propagateChildLabel(state, label, asImgAlt = false) {
  if (!label) return;
  const topLink = state.linkStack[state.linkStack.length - 1];
  if (topLink) {
    if (asImgAlt && !topLink.imgAlt) topLink.imgAlt = label;
    else if (!asImgAlt && !topLink.childLabel) topLink.childLabel = label;
  }
  const topBtn = state.buttonStack[state.buttonStack.length - 1];
  if (topBtn) {
    if (asImgAlt && !topBtn.imgAlt) topBtn.imgAlt = label;
    else if (!asImgAlt && !topBtn.childLabel) topBtn.childLabel = label;
  }
  const topLbl = state.labelStack[state.labelStack.length - 1];
  if (topLbl) topLbl.hasContent = true;
  if (state.activeH1 && !state.activeH1.imgAlt) state.activeH1.imgAlt = label;
}

export function handleMetaTag(attrs, state) {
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
  else if (ogKey === "og:image" && !state.og.imageRaw) state.og.imageRaw = cleanUrlAttr(rawContent);
}

export function handleLinkTag(attrs, state) {
  if (attrs.isEmpty) return;
  const href = cleanUrlAttr(attrs.get("href"));
  if (!href) return;
  const rels = (attrs.get("rel") || "").toLowerCase().split(/\s+/).filter(Boolean);
  const isLoadedResource =
    rels.includes("stylesheet") || rels.includes("preload") || rels.includes("modulepreload");
  if (isLoadedResource) scanUrlPatterns(href, state);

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

export function handleImgTag(attrs, state) {
  state.images.total += 1;
  if (!attrs.has("alt")) {
    state.images.missingAlt += 1;
  } else if (
    state.linkStack.length > 0 ||
    state.buttonStack.length > 0 ||
    state.labelStack.length > 0 ||
    state.activeH1
  ) {
    propagateChildLabel(state, cleanText(attrs.get("alt")), true);
  }

  if (!hasDimensionAttr(attrs.get("width")) || !hasDimensionAttr(attrs.get("height"))) {
    state.images.withoutDimensions += 1;
  }

  const src = cleanUrlAttr(attrs.get("src"));
  const srcset = cleanUrlAttr(attrs.get("srcset"));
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

export function handleAnchorTag(attrs, state, visibleTexts, isSelfClosed) {
  if (!attrs.has("href")) return;
  // En HTML5, un <a> ouvrant ferme l'éventuel <a> précédent non fermé.
  if (state.linkStack.length > 0) state.linkStack.pop().endIdx = visibleTexts.length;

  const rawHref = cleanUrlAttr(attrs.get("href"));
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
    endIdx: isSelfClosed ? visibleTexts.length : -1,
    ariaLabel: cleanText(attrs.get("aria-label")),
    labelledBy: (attrs.get("aria-labelledby") || "").trim(),
    title: cleanText(attrs.get("title")),
    imgAlt: "",
    childLabel: "",
  };
  state.links.push(entry);
  if (!isSelfClosed) state.linkStack.push(entry);
}

export function recordCommonAttrs(tag, attrs, isVoid, state, visibleTexts) {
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
