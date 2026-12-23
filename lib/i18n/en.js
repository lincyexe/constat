// Catalogue complet des textes anglais (américain) du moteur Constat.
// Mêmes clés exactement que lib/i18n/fr.js.

import { KB, MB, clipText } from "../rules/helpers.js";
import { EN_ADVICE } from "./en-advice.js";

const format = {
  int(number) {
    return Math.round(number)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  },
  bytes(bytes) {
    if (bytes >= MB) {
      return `${(bytes / MB).toFixed(1)} MB`;
    }
    if (bytes >= KB) {
      return `${format.int(Math.round(bytes / KB))} KB`;
    }
    return `${format.int(bytes)} ${bytes === 1 ? "byte" : "bytes"}`;
  },
};

const categories = [
  { id: "securite", label: "Security" },
  { id: "mobile", label: "Mobile & speed" },
  { id: "google", label: "Search visibility" },
  { id: "accessibilite", label: "Accessibility" },
  { id: "confiance", label: "Trust" },
];

const caps = {
  https: "Your site does not use a secure HTTPS connection.",
  indexable: "Your site asks search engines not to list it.",
};

const OG_LABELS = {
  title: "the title",
  description: "the description",
  image: "the image",
};

const CONTACT_LABELS = {
  phone: "a phone number",
  email: "an email address",
  form: "a contact form",
  contactLink: "a contact link",
};

function plural(count, one, many) {
  return count === 1 ? one : many;
}

function pageWeightScope(measured, found) {
  if (typeof found !== "number" || found <= 0) return "";
  return `, across ${measured} of ${found} ${plural(found, "resource", "resources")} measured`;
}

function measuredImagesLabel(measured) {
  return `${measured} measured ${plural(measured, "image", "images")}`;
}

const details = {
  // Partagés et preuves formatées
  jsRendered: () =>
    "This page relies on JavaScript to render, so its visible content could not be checked.",
  resourceSize: ({ url, bytes }) =>
    clipText(`${clipText(url || "resource", 260)} (${format.bytes(bytes)})`),
  headingSkip: ({ from, to }) => `H${from} to H${to}`,

  // Sécurité
  "https.unknown": () => "Could not determine the site's final address.",
  "https.ok": () => "The page loads over HTTPS (an encrypted connection).",
  "https.problem": () =>
    "The page loads over plain HTTP, without encryption (no security padlock).",

  "httpsRedirect.unknown": () =>
    "We could not check whether http:// redirects to https://.",
  "httpsRedirect.ok": () =>
    "Visiting http:// automatically redirects to https://.",
  "httpsRedirect.problem": () =>
    "The http:// address does not automatically redirect to https://.",

  "mixedContent.noUrl": () =>
    "Cannot check for mixed content without knowing the final address.",
  "mixedContent.notHttps": () =>
    "The page is not on HTTPS yet, so mixed content does not apply.",
  "mixedContent.unknown": () =>
    "Could not check whether the page loads any insecure files.",
  "mixedContent.invalid": () =>
    "Could not read the mixed-content measurement.",
  "mixedContent.ok": () =>
    "No resources loaded over insecure HTTP were found.",
  "mixedContent.problem": ({ count }) =>
    `${count} ${plural(count, "resource is", "resources are")} loaded over insecure HTTP on an HTTPS page.`,

  "hsts.unknown": () =>
    "Could not check whether the HSTS security header is enabled.",
  "hsts.ok": () => "The HSTS security header is enabled.",
  "hsts.improve": () => "No HSTS security header was found.",

  "nosniff.unknown": () =>
    "Could not check for the X-Content-Type-Options header.",
  "nosniff.ok": () =>
    "The X-Content-Type-Options (nosniff) security header is set.",
  "nosniff.improve": () =>
    "No X-Content-Type-Options (nosniff) security header was found.",

  "frameProtection.unknown": () =>
    "Could not check whether the site blocks embedding in external frames.",
  "frameProtection.ok": () =>
    "Protection against embedding in another site's frame is active.",
  "frameProtection.improve": () =>
    "No protection against embedding in an external frame was found.",

  // Mobile et vitesse
  "viewport.unknown": () => "Could not check the page's mobile viewport tag.",
  "viewport.missing": () =>
    "No viewport tag (mobile scaling setting) was found.",
  "viewport.noDeviceWidth": () =>
    "A viewport tag is present, but it does not match the phone screen width.",
  "viewport.blocksZoom": () =>
    "A viewport tag is present, but it prevents visitors from zooming in on phones.",
  "viewport.ok": () =>
    "A valid viewport tag (mobile scaling setting) was found.",

  "pageWeight.unknown": () =>
    "Could not measure the home page's total download size.",
  "pageWeight.noneMeasured": ({ found }) =>
    `None of the ${found} ${plural(found, "resource", "resources")} on the page could be measured.`,
  "pageWeight.tooFewMeasured": ({ totalBytes, measured, found }) =>
    `At least ${format.bytes(totalBytes)}, but too few files were measured (${measured} of ${found}) to be sure.`,
  "pageWeight.ok": ({ totalBytes, measured, found }) =>
    `Measured total weight: ${format.bytes(totalBytes)} (recommended: 1.5 MB or less)${pageWeightScope(measured, found)}.`,
  "pageWeight.improve": ({ totalBytes, measured, found }) =>
    `Measured total weight: ${format.bytes(totalBytes)} (recommended: 1.5 MB or less)${pageWeightScope(measured, found)}.`,
  "pageWeight.problem": ({ totalBytes, measured, found }) =>
    `Measured total weight: ${format.bytes(totalBytes)} (over 4 MB, loading gets very heavy)${pageWeightScope(measured, found)}.`,

  "heavyImages.unknown": () => "Could not check image file sizes on the page.",
  "heavyImages.unmeasuredHtmlImages": () =>
    "The images on the page could not be measured.",
  "heavyImages.noImages": () => "No images on this page.",
  "heavyImages.noneMeasured": ({ count }) =>
    `Could not measure the size of the ${count} ${plural(count, "image", "images")} found.`,
  "heavyImages.problem": ({ count, maxBytes, measured }) =>
    `${count} ${plural(count, "image exceeds", "images exceed")} 1 MB (the largest is ${format.bytes(maxBytes)}) out of ${measuredImagesLabel(measured)}.`,
  "heavyImages.improve": ({ count, maxBytes, measured }) =>
    `${count} ${plural(count, "image weighs", "images weigh")} between 500 KB and 1 MB (the largest is ${format.bytes(maxBytes)}) out of ${measuredImagesLabel(measured)}.`,
  "heavyImages.ok": ({ maxBytes, measured }) =>
    `No oversized images across ${measuredImagesLabel(measured)} (the largest is ${format.bytes(maxBytes)}).`,

  "responseTime.unknown": () => "Could not measure server response time.",
  "responseTime.ok": ({ ms }) =>
    `Measured response time: ${format.int(ms)} ms (recommended: 800 ms or less).`,
  "responseTime.improve": ({ ms }) =>
    `Measured response time: ${format.int(ms)} ms (recommended: 800 ms or less).`,
  "responseTime.problem": ({ ms }) =>
    `Measured response time: ${format.int(ms)} ms (above 1,800 ms, the delay becomes noticeable).`,

  "compression.unknown": () =>
    "Could not check whether the server compresses the page.",
  "compression.ok": () => "Server compression (gzip or Brotli) is enabled.",
  "compression.smallPage": () =>
    "The page is already so tiny that compression would not help.",
  "compression.improve": () =>
    "The page is sent without compression (gzip or Brotli).",

  "imageDimensions.unknown": () => "Could not check image dimensions.",
  "imageDimensions.unknownCount": () => "Could not count images on the page.",
  "imageDimensions.noImages": () => "No images on this page.",
  "imageDimensions.unknownMissing": () =>
    "Could not check whether images declare width and height.",
  "imageDimensions.ok": ({ total }) =>
    total === 1
      ? "The single image on the page declares its dimensions."
      : `All ${total} images declare their dimensions.`,
  "imageDimensions.improve": ({ missing, total }) =>
    `${missing} of ${total} ${plural(total, "image", "images")} ${plural(missing, "is", "are")} missing width and height attributes.`,

  // Visibilité sur Google / moteurs de recherche
  "indexable.bothBlocked": () =>
    "Both robots.txt and a meta robots tag (noindex) tell search engines not to list this site.",
  "indexable.robotsBlocked": () =>
    "The robots.txt file blocks search engines from crawling your site.",
  "indexable.metaNoindex": () =>
    "A 'noindex' directive on the home page asks search engines not to list it.",
  "indexable.unknown": () =>
    "Could not fully verify whether search engines are allowed to list your site.",
  "indexable.ok": () =>
    "No indexing block (noindex or robots.txt) was found.",

  "title.unknown": () => "Could not check the home page title.",
  "title.missing": () => "No <title> tag was found on the home page.",
  "title.multiple": ({ count }) =>
    `${count} <title> tags were found on the home page (there should only be one).`,
  "title.tooShort": ({ length }) =>
    `The title is ${length} ${plural(length, "character", "characters")} long, which is a bit short (recommended: 15 to 65 characters).`,
  "title.tooLong": ({ length }) =>
    `The title is ${length} characters long, which is a bit long (recommended: 15 to 65 characters).`,
  "title.ok": ({ length }) =>
    `The title is ${length} characters long (recommended: 15 to 65 characters).`,

  "description.unknown": () =>
    "Could not check the search summary (meta description).",
  "description.missing": () =>
    "No meta description tag was found on the home page.",
  "description.tooShort": ({ length }) =>
    `The description is ${length} ${plural(length, "character", "characters")} long, which is a bit short (recommended: 70 to 170 characters).`,
  "description.tooLong": ({ length }) =>
    `The description is ${length} characters long, which is a bit long (recommended: 70 to 170 characters).`,
  "description.ok": ({ length }) =>
    `The description is ${length} characters long (recommended: 70 to 170 characters).`,

  "h1.unknown": () => "Could not check the page's main heading.",
  "h1.unknownCount": () => "Could not count main headings (H1 tags) on the page.",
  "h1.missing": () =>
    "No main heading (H1 tag) was found on the home page.",
  "h1.multiple": ({ count }) =>
    `${count} main headings (H1 tags) were found; one is recommended.`,
  "h1.ok": () => "1 main heading (H1 tag) was found on the home page.",

  "socialPreview.unknown": () =>
    "Could not check link sharing metadata (Open Graph).",
  "socialPreview.ok": () =>
    "Sharing title, description, and image (Open Graph) are all present.",
  "socialPreview.none": () =>
    "No link sharing metadata (Open Graph) was found on the page.",
  "socialPreview.incomplete": ({ missing }) => {
    const labels = missing.map((item) => OG_LABELS[item] || item);
    return `Incomplete sharing preview (Open Graph): missing ${labels.join(" and ")}.`;
  },

  "sitemap.unknown": () => "Could not verify the sitemap file.",
  "sitemap.ok": () => "A sitemap (sitemap.xml) was found.",
  "sitemap.improve": () => "No sitemap (sitemap.xml) was found.",

  // Accessibilité
  "lang.unknown": () => "Could not check the declared page language.",
  "lang.missing": () =>
    "No language is declared in the page's HTML (missing lang attribute).",
  "lang.invalid": ({ lang }) =>
    `The language code "${lang}" does not match the standard format (for example "en").`,
  "lang.ok": ({ lang }) => `Declared language: "${lang}".`,

  "imageAlt.unknown": () => "Could not check image alt descriptions.",
  "imageAlt.unknownCount": () => "Could not count images on the page.",
  "imageAlt.noImages": () => "No images on this page.",
  "imageAlt.unknownMissing": () => "Could not check image alt attributes.",
  "imageAlt.ok": ({ total }) =>
    total === 1
      ? "The single image on the page has alt text."
      : `All ${total} images have alt text.`,
  "imageAlt.missing": ({ missing, total }) =>
    `${missing} of ${total} ${plural(total, "image", "images")} ${plural(missing, "is", "are")} missing alt text (alt attribute).`,

  "headings.unknown": () => "Could not check the page's heading structure.",
  "headings.unknownLevels": () => "Could not read heading levels on the page.",
  "headings.missing": () =>
    "No headings (H1 through H6) were found to structure the page.",
  "headings.ok": ({ count, min, max }) => {
    const range = min === max ? `level ${min}` : `levels ${min} to ${max}`;
    return `${count} properly ordered ${plural(count, "heading", "headings")} (${range}) with no skipped levels.`;
  },
  "headings.skips": ({ count, firstFrom, firstTo }) =>
    `${count} skipped heading ${plural(count, "level", "levels")} found (for example H${firstFrom} to H${firstTo}).`,

  "linkNames.unknown": () => "Could not check link and button names.",
  "linkNames.unknownCount": () => "Could not count links and buttons on the page.",
  "linkNames.incomplete": () => "Link and button data is incomplete.",
  "linkNames.none": () => "No links or buttons on this page.",
  "linkNames.ok": ({ total }) =>
    total === 1
      ? "The single link or button on the page has a readable name."
      : `All ${total} links and buttons have a readable name.`,
  "linkNames.missing": ({ missing, total }) =>
    `${missing} of ${total} ${plural(total, "link or button", "links and buttons")} ${plural(missing, "has", "have")} no readable name.`,

  "fieldLabels.unknown": () => "Could not check form fields.",
  "fieldLabels.unknownCount": () => "Could not count form fields on the page.",
  "fieldLabels.none": () => "No form fields on this page.",
  "fieldLabels.unknownMissing": () => "Could not check form field labels.",
  "fieldLabels.ok": ({ total }) =>
    total === 1
      ? "The single form field found has a clear label."
      : `All ${total} form fields found have clear labels.`,
  "fieldLabels.missing": ({ missing, total }) =>
    `${missing} of ${total} form ${plural(total, "field", "fields")} ${plural(missing, "is", "are")} missing a linked label.`,

  // Confiance
  "legal.unknown": () => "Could not check for a legal notice or terms link.",
  "legal.ok": () =>
    "A link to a legal notice or terms page was found on the home page.",
  "legal.truncated": () =>
    "The page was too large to read in full, so we didn't find a legal notice or terms link in the part we read.",
  "legal.missing": () =>
    "We didn't find a link to a legal notice or terms page on the home page.",

  "contact.unknown": () => "Could not check for contact options on the home page.",
  "contact.allUnknown": () => "Contact information could not be checked.",
  "contact.truncated": () =>
    "The page was too large to read in full, so we didn't find contact details in the part we read.",
  "contact.missing": () =>
    "We didn't find a phone number, email address, contact form, or contact link on the home page.",
  "contact.ok": ({ found }) => {
    const labels = found.map((item) => CONTACT_LABELS[item] || item);
    const summary =
      labels.length === 1
        ? labels[0]
        : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
    return `Found on the home page: ${summary}.`;
  },

  "privacy.unknown": () => "Could not check for a privacy policy link.",
  "privacy.ok": () =>
    "A link to a privacy policy was found on the home page.",
  "privacy.truncated": () =>
    "The page was too large to read in full, so we didn't find a privacy policy link in the part we read.",
  "privacy.missing": () =>
    "We didn't find a link to a privacy policy on the home page.",

  "trackers.unknown": () =>
    "Could not check for tracking scripts in the page's HTML.",
  "trackers.none": () =>
    "No known analytics or ad trackers were detected in the page's HTML.",
  "trackers.withConsent": ({ count, consentTool }) =>
    `${count} tracking ${plural(count, "tool", "tools")} detected, along with a consent tool (${consentTool}).`,
  "trackers.withoutConsent": ({ count }) =>
    `${count} tracking ${plural(count, "tool", "tools")} detected in the HTML with no recognized consent tool.`,

  "favicon.unknown": () => "Could not check for a site icon (favicon).",
  "favicon.ok": () => "A site icon (favicon) was found.",
  "favicon.improve": () =>
    "No site icon (favicon) was declared on the home page.",
};

function verdict({ score, capped, counts, blockerTitle, firstTitle, jsRendered }) {
  if (score === null) {
    if (jsRendered === true) {
      return "This page relies heavily on JavaScript, so too few checks could run to compute a reliable score.";
    }
    return "Too few checks could run to compute a reliable score for your site.";
  }

  if (capped) {
    if (counts.problem === 1) {
      return `Your site has 1 major blocker: "${blockerTitle}" (score capped at ${score}/100).`;
    }
    return `Your site has ${counts.problem} important issues to fix first, starting with "${blockerTitle}" (score capped at ${score}/100).`;
  }

  let intro = "Your site needs several fixes";
  if (score >= 75) {
    intro = "Your site is in solid shape overall";
  } else if (score >= 50) {
    intro = "Your site has a solid foundation";
  }

  if (counts.problem === 1) {
    return `${intro}, with 1 important issue worth fixing soon: "${firstTitle}".`;
  }
  if (counts.problem > 1) {
    return `${intro}, with ${counts.problem} important issues worth fixing soon, starting with "${firstTitle}".`;
  }
  if (counts.improve === 1) {
    return `No serious issues found, just 1 thing left to improve: "${firstTitle}".`;
  }
  if (counts.improve > 1) {
    return `No serious issues found, and ${counts.improve} items could be improved, starting with "${firstTitle}".`;
  }
  if (counts.unknown === 0) {
    return "Nice work: every check passed on your home page.";
  }
  if (counts.unknown === 1) {
    return "Every completed check passed on your home page (1 check could not run).";
  }
  return `Every completed check passed on your home page (${counts.unknown} checks could not run).`;
}

export default {
  categories,
  advice: EN_ADVICE,
  details,
  verdict,
  caps,
  format,
};
