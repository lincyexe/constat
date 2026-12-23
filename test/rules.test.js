import test from "node:test";
import assert from "node:assert/strict";
import { ALL_RULES, RULES_BY_ID } from "../lib/rules/index.js";
import {
  HEAVY_IMAGE_MIN,
  PAGE_WEIGHT_IMPROVE_MAX,
  PAGE_WEIGHT_OK_MAX,
  RESPONSE_IMPROVE_MAX,
  RESPONSE_OK_MAX,
  VERY_HEAVY_IMAGE_MIN,
} from "../lib/rules/mobile.js";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  TITLE_MIN,
} from "../lib/rules/search.js";
import { getAdvice, getTexts, renderDetail } from "../lib/i18n/index.js";
import { makeGoodFacts } from "./fixtures/facts.js";

const EXPECTED_RULES = [
  ["https", "security", 3],
  ["https-redirect", "security", 2],
  ["mixed-content", "security", 2],
  ["hsts", "security", 1],
  ["nosniff", "security", 1],
  ["frame-protection", "security", 1],
  ["viewport", "mobile", 3],
  ["page-weight", "mobile", 2],
  ["heavy-images", "mobile", 2],
  ["response-time", "mobile", 2],
  ["compression", "mobile", 1],
  ["image-dimensions", "mobile", 1],
  ["indexable", "search", 3],
  ["title", "search", 3],
  ["description", "search", 2],
  ["h1", "search", 1],
  ["social-preview", "search", 1],
  ["sitemap", "search", 1],
  ["lang", "accessibility", 1],
  ["image-alt", "accessibility", 2],
  ["headings", "accessibility", 1],
  ["link-names", "accessibility", 2],
  ["field-labels", "accessibility", 2],
  ["legal", "trust", 3],
  ["contact", "trust", 2],
  ["privacy", "trust", 2],
  ["trackers", "trust", 2],
  ["favicon", "trust", 1],
];

const ALL_STATUSES = ["ok", "improve", "problem", "unknown"];
const VALID_EFFORTS = new Set(["quick", "medium", "long"]);
const VALID_WHO = new Set(["owner", "developer"]);

// A rule returns a text key: it is translated into French here to read what the user will see.
function evalRule(id, overrides) {
  const result = RULES_BY_ID[id].evaluate(makeGoodFacts(overrides));
  return { ...result, detail: renderDetail(result.detail, "fr") };
}

test("Catalog matches the specification: 28 rules, exact categories and weights", () => {
  assert.equal(ALL_RULES.length, 28);
  const actual = ALL_RULES.map((rule) => [rule.id, rule.category, rule.weight]);
  assert.deepEqual(actual, EXPECTED_RULES);
});

test("Complete and valid advice for each rule and each status", () => {
  for (const [rule, lang] of ALL_RULES.flatMap((item) => [[item, "fr"], [item, "en"]])) {
    const texts = getTexts(lang);
    assert.equal(Object.keys(texts.advice).length, 28);
    for (const status of ALL_STATUSES) {
      const advice = getAdvice(texts, rule.id, status);
      assert.equal(typeof advice.title, "string");
      assert.ok(advice.title.length > 0, `${rule.id}.${status} must have a title`);
      assert.ok(
        advice.title.length <= 60,
        `Title too long (${advice.title.length} > 60) for ${rule.id}.${status}: "${advice.title}"`,
      );
      assert.ok(advice.why.length > 10, `${rule.id} must explain why it matters`);
      assert.ok(advice.fix.length > 10, `${rule.id} doit expliquer comment corriger`);
      assert.ok(VALID_EFFORTS.has(advice.effort), `Invalid effort for ${rule.id}`);
      assert.ok(VALID_WHO.has(advice.who), `Invalid audience for ${rule.id}`);

      const combined = `${advice.title} ${advice.why} ${advice.fix}`.toLowerCase();
      assert.ok(!combined.includes("infraction"), `${rule.id} must never claim that a law is broken`);
      assert.ok(!combined.includes("premier sur google"), `${rule.id} must never promise the first place`);
    }
  }
});

// --- Security ---

test("Rule https: ok, problem, unknown", () => {
  assert.equal(evalRule("https", { finalUrl: "https://site.example/" }).status, "ok");
  assert.equal(evalRule("https", { finalUrl: "http://site.example/" }).status, "problem");
  assert.equal(evalRule("https", { finalUrl: null }).status, "unknown");
  assert.equal(evalRule("https", { finalUrl: "pas-une-url" }).status, "unknown");
});

test("Rule https-redirect: ok, problem, unknown", () => {
  assert.equal(evalRule("https-redirect", { httpRedirectsToHttps: true }).status, "ok");
  assert.equal(evalRule("https-redirect", { httpRedirectsToHttps: false }).status, "problem");
  assert.equal(evalRule("https-redirect", { httpRedirectsToHttps: null }).status, "unknown");
});

test("Rule mixed-content: ok, problem (array and number), unknown", () => {
  assert.equal(evalRule("mixed-content", { html: { mixedContent: [] } }).status, "ok");
  assert.equal(evalRule("mixed-content", { html: { mixedContent: 0 } }).status, "ok");

  const withUrls = evalRule("mixed-content", {
    html: {
      mixedContent: [
        "http://site.example/a.jpg",
        "http://site.example/b.jpg",
        "http://site.example/c.jpg",
        "http://site.example/d.jpg",
        "http://site.example/e.jpg",
        "http://site.example/f.jpg",
      ],
    },
  });
  assert.equal(withUrls.status, "problem");
  assert.equal(withUrls.evidence.length, 5);

  assert.equal(evalRule("mixed-content", { html: { mixedContent: 2 } }).status, "problem");
  assert.equal(evalRule("mixed-content", { html: { mixedContent: null } }).status, "unknown");
  assert.equal(evalRule("mixed-content", { finalUrl: "http://site.example/" }).status, "unknown");
});

test("Security header rules (hsts, nosniff, frame-protection)", () => {
  assert.equal(evalRule("hsts", { headers: { hsts: true } }).status, "ok");
  assert.equal(evalRule("hsts", { headers: { hsts: false } }).status, "improve");
  assert.equal(evalRule("hsts", { headers: { hsts: null } }).status, "unknown");

  assert.equal(evalRule("nosniff", { headers: { nosniff: true } }).status, "ok");
  assert.equal(evalRule("nosniff", { headers: { nosniff: false } }).status, "improve");
  assert.equal(evalRule("nosniff", { headers: { nosniff: null } }).status, "unknown");

  assert.equal(evalRule("frame-protection", { headers: { frameProtection: true } }).status, "ok");
  assert.equal(evalRule("frame-protection", { headers: { frameProtection: false } }).status, "improve");
  assert.equal(evalRule("frame-protection", { headers: { frameProtection: null } }).status, "unknown");
});

// --- Mobile and speed ---

test("Rule viewport: ok, improve, problem, unknown", () => {
  assert.equal(evalRule("viewport", { html: { viewport: "width=device-width, initial-scale=1" } }).status, "ok");
  assert.equal(evalRule("viewport", { html: { viewport: "width=1024" } }).status, "improve");
  assert.equal(
    evalRule("viewport", { html: { viewport: "width=device-width, initial-scale=1, user-scalable=no" } }).status,
    "improve",
  );
  assert.equal(
    evalRule("viewport", { html: { viewport: "width=device-width, maximum-scale=1.0" } }).status,
    "improve",
  );
  assert.equal(evalRule("viewport", { html: { viewport: null } }).status, "problem");
  assert.equal(evalRule("viewport", { html: null }).status, "unknown");
});

test("Rule page-weight: exact thresholds at 1.5 MB and 4 MB + unknown", () => {
  assert.equal(
    evalRule("page-weight", { html: { bytes: 0 }, resources: { found: 2, measured: 2, totalBytes: PAGE_WEIGHT_OK_MAX } })
      .status,
    "ok",
  );
  assert.equal(
    evalRule("page-weight", {
      html: { bytes: 0 },
      resources: { found: 2, measured: 2, totalBytes: PAGE_WEIGHT_OK_MAX + 1 },
    }).status,
    "improve",
  );
  assert.equal(
    evalRule("page-weight", {
      html: { bytes: 0 },
      resources: { found: 2, measured: 2, totalBytes: PAGE_WEIGHT_IMPROVE_MAX },
    }).status,
    "improve",
  );
  assert.equal(
    evalRule("page-weight", {
      html: { bytes: 0 },
      resources: { found: 2, measured: 2, totalBytes: PAGE_WEIGHT_IMPROVE_MAX + 1 },
    }).status,
    "problem",
  );
  assert.equal(evalRule("page-weight", { resources: null }).status, "unknown");
  assert.equal(
    evalRule("page-weight", { resources: { found: 5, measured: 0, totalBytes: 0, items: [] } }).status,
    "unknown",
  );
});

test("Rule heavy-images: exact thresholds at 500 KB and 1 MB, no image and unknown", () => {
  const noImage = evalRule("heavy-images", {
    html: { images: { total: 0, missingAlt: 0, withoutDimensions: 0 } },
    resources: { items: [{ url: "https://site.example/app.js", type: "script", bytes: 50000 }] },
  });
  assert.equal(noImage.status, "ok");
  assert.match(noImage.detail, /Aucune image/);

  assert.equal(
    evalRule("heavy-images", {
      resources: { items: [{ url: "https://site.example/a.jpg", type: "image", bytes: HEAVY_IMAGE_MIN - 1 }] },
    }).status,
    "ok",
  );
  assert.equal(
    evalRule("heavy-images", {
      resources: { items: [{ url: "https://site.example/a.jpg", type: "image", bytes: HEAVY_IMAGE_MIN }] },
    }).status,
    "improve",
  );
  assert.equal(
    evalRule("heavy-images", {
      resources: { items: [{ url: "https://site.example/a.jpg", type: "image", bytes: VERY_HEAVY_IMAGE_MIN - 1 }] },
    }).status,
    "improve",
  );
  assert.equal(
    evalRule("heavy-images", {
      resources: { items: [{ url: "https://site.example/a.jpg", type: "image", bytes: VERY_HEAVY_IMAGE_MIN }] },
    }).status,
    "problem",
  );
  assert.equal(
    evalRule("heavy-images", {
      resources: { items: [{ url: "https://site.example/a.jpg", type: "image", bytes: null }] },
    }).status,
    "unknown",
  );
  assert.equal(evalRule("heavy-images", { resources: null }).status, "unknown");
});

test("Rule response-time: exact thresholds at 800 ms and 1,800 ms + unknown", () => {
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_OK_MAX }).status, "ok");
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_OK_MAX + 1 }).status, "improve");
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_IMPROVE_MAX }).status, "improve");
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_IMPROVE_MAX + 1 }).status, "problem");
  assert.equal(evalRule("response-time", { responseMs: null }).status, "unknown");
});

test("Rule compression: ok, improve, unknown", () => {
  assert.equal(evalRule("compression", { headers: { compression: true } }).status, "ok");
  assert.equal(evalRule("compression", { headers: { compression: false } }).status, "improve");
  assert.equal(evalRule("compression", { headers: { compression: null } }).status, "unknown");
});

test("Rule image-dimensions: ok, no image, improve, unknown and jsRendered", () => {
  assert.equal(evalRule("image-dimensions", { html: { images: { total: 3, withoutDimensions: 0 } } }).status, "ok");
  const zero = evalRule("image-dimensions", { html: { images: { total: 0, withoutDimensions: 0 } } });
  assert.equal(zero.status, "ok");
  assert.match(zero.detail, /Aucune image/);
  assert.equal(evalRule("image-dimensions", { html: { images: { total: 3, withoutDimensions: 1 } } }).status, "improve");
  assert.equal(evalRule("image-dimensions", { html: { images: null } }).status, "unknown");
  assert.equal(evalRule("image-dimensions", { html: { jsRendered: true } }).status, "unknown");
});

// --- Search ---

test("Rule indexable: ok, problem (robots.txt or noindex), unknown", () => {
  assert.equal(evalRule("indexable", { robotsBlocksAll: false, html: { robotsMeta: "index, follow" } }).status, "ok");
  assert.equal(evalRule("indexable", { robotsBlocksAll: true, html: { robotsMeta: null } }).status, "problem");
  assert.equal(evalRule("indexable", { robotsBlocksAll: false, html: { robotsMeta: "noindex, nofollow" } }).status, "problem");
  assert.equal(evalRule("indexable", { robotsBlocksAll: null, html: { robotsMeta: "noindex" } }).status, "problem");
  assert.equal(evalRule("indexable", { robotsBlocksAll: null, html: { robotsMeta: null } }).status, "unknown");
});

test("Rule title: exact thresholds at 15 and 65 characters, duplicates, missing, unknown", () => {
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MIN - 1), titleCount: 1 } }).status, "improve");
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MIN), titleCount: 1 } }).status, "ok");
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MAX), titleCount: 1 } }).status, "ok");
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MAX + 1), titleCount: 1 } }).status, "improve");
  assert.equal(evalRule("title", { html: { title: "Boulangerie Exemple Mulhouse", titleCount: 2 } }).status, "improve");
  assert.equal(evalRule("title", { html: { title: null, titleCount: 0 } }).status, "problem");
  assert.equal(evalRule("title", { html: null }).status, "unknown");
});

test("Rule description: exact thresholds at 70 and 170 characters, missing, unknown", () => {
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MIN - 1) } }).status, "improve");
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MIN) } }).status, "ok");
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MAX) } }).status, "ok");
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MAX + 1) } }).status, "improve");
  assert.equal(evalRule("description", { html: { description: null } }).status, "problem");
  assert.equal(evalRule("description", { html: null }).status, "unknown");
});

test("Rule h1: ok, improve, problem, unknown and jsRendered", () => {
  assert.equal(evalRule("h1", { html: { h1: ["Titre principal"] } }).status, "ok");
  assert.equal(evalRule("h1", { html: { h1: ["Titre 1", "Titre 2"] } }).status, "improve");
  assert.equal(evalRule("h1", { html: { h1: [] } }).status, "problem");
  assert.equal(evalRule("h1", { html: { h1: null } }).status, "unknown");
  assert.equal(evalRule("h1", { html: { h1: [], jsRendered: true } }).status, "unknown");
});

test("Rule social-preview: ok, improve (partial and empty), unknown", () => {
  assert.equal(
    evalRule("social-preview", { html: { og: { title: "T", description: "D", image: "https://x.example/i.jpg" } } })
      .status,
    "ok",
  );
  assert.equal(
    evalRule("social-preview", { html: { og: { title: "T", description: "D", image: null } } }).status,
    "improve",
  );
  assert.equal(
    evalRule("social-preview", { html: { og: { title: null, description: null, image: null } } }).status,
    "improve",
  );
  assert.equal(evalRule("social-preview", { html: { og: null } }).status, "unknown");
});

test("Rule sitemap: ok, improve, unknown", () => {
  assert.equal(evalRule("sitemap", { sitemap: true }).status, "ok");
  assert.equal(evalRule("sitemap", { sitemap: false }).status, "improve");
  assert.equal(evalRule("sitemap", { sitemap: null }).status, "unknown");
});

// --- Accessibility ---

test("Rule lang: ok, improve, problem, unknown", () => {
  assert.equal(evalRule("lang", { html: { lang: "fr" } }).status, "ok");
  assert.equal(evalRule("lang", { html: { lang: "fr-FR" } }).status, "ok");
  assert.equal(evalRule("lang", { html: { lang: "français" } }).status, "improve");
  assert.equal(evalRule("lang", { html: { lang: null } }).status, "problem");
  assert.equal(evalRule("lang", { html: null }).status, "unknown");
});

test("Rule image-alt: ok, no image, improve, problem, unknown and jsRendered", () => {
  assert.equal(evalRule("image-alt", { html: { images: { total: 4, missingAlt: 0 } } }).status, "ok");
  const zero = evalRule("image-alt", { html: { images: { total: 0, missingAlt: 0 } } });
  assert.equal(zero.status, "ok");
  assert.match(zero.detail, /Aucune image/);
  assert.equal(evalRule("image-alt", { html: { images: { total: 5, missingAlt: 2 } } }).status, "improve");
  assert.equal(evalRule("image-alt", { html: { images: { total: 2, missingAlt: 1 } } }).status, "problem");
  assert.equal(evalRule("image-alt", { html: { images: { total: 10, missingAlt: 3 } } }).status, "problem");
  assert.equal(evalRule("image-alt", { html: { images: null } }).status, "unknown");
  assert.equal(evalRule("image-alt", { html: { images: { total: 5, missingAlt: 5 }, jsRendered: true } }).status, "unknown");
});

test("Rule headings: ok, improve, problem, unknown and jsRendered", () => {
  assert.equal(evalRule("headings", { html: { headingLevels: [1, 2, 2, 3, 2] } }).status, "ok");
  assert.equal(evalRule("headings", { html: { headingLevels: [1, 3] } }).status, "improve");
  assert.equal(evalRule("headings", { html: { headingLevels: [] } }).status, "problem");
  assert.equal(evalRule("headings", { html: { headingLevels: null } }).status, "unknown");
  assert.equal(evalRule("headings", { html: { headingLevels: [], jsRendered: true } }).status, "unknown");
});

test("Rule link-names: ok, no link, improve, problem, unknown and jsRendered", () => {
  assert.equal(
    evalRule("link-names", { html: { links: { total: 10, withoutName: 0 }, buttons: { total: 2, withoutName: 0 } } })
      .status,
    "ok",
  );
  const zero = evalRule("link-names", {
    html: { links: { total: 0, withoutName: 0 }, buttons: { total: 0, withoutName: 0 } },
  });
  assert.equal(zero.status, "ok");
  assert.match(zero.detail, /Aucun lien ni bouton/);
  assert.equal(
    evalRule("link-names", { html: { links: { total: 20, withoutName: 2 }, buttons: { total: 0, withoutName: 0 } } })
      .status,
    "improve",
  );
  assert.equal(
    evalRule("link-names", { html: { links: { total: 20, withoutName: 5 }, buttons: { total: 0, withoutName: 0 } } })
      .status,
    "problem",
  );
  assert.equal(
    evalRule("link-names", { html: { links: { total: 4, withoutName: 1 }, buttons: { total: 0, withoutName: 0 } } })
      .status,
    "problem",
  );
  assert.equal(evalRule("link-names", { html: { links: null, buttons: null } }).status, "unknown");
  assert.equal(evalRule("link-names", { html: { jsRendered: true } }).status, "unknown");
});

test("Rule field-labels: ok, no field, improve, problem, unknown and jsRendered", () => {
  assert.equal(evalRule("field-labels", { html: { fields: { total: 3, withoutLabel: 0 } } }).status, "ok");
  const zero = evalRule("field-labels", { html: { fields: { total: 0, withoutLabel: 0 } } });
  assert.equal(zero.status, "ok");
  assert.match(zero.detail, /Aucun champ de formulaire/);
  assert.equal(evalRule("field-labels", { html: { fields: { total: 5, withoutLabel: 1 } } }).status, "improve");
  assert.equal(evalRule("field-labels", { html: { fields: { total: 2, withoutLabel: 1 } } }).status, "problem");
  assert.equal(evalRule("field-labels", { html: { fields: { total: 8, withoutLabel: 3 } } }).status, "problem");
  assert.equal(evalRule("field-labels", { html: { fields: null } }).status, "unknown");
  assert.equal(evalRule("field-labels", { html: { jsRendered: true } }).status, "unknown");
});

// --- Trust ---

test("Rule legal: ok, problem (without accusing anyone), unknown and jsRendered", () => {
  assert.equal(evalRule("legal", { html: { legalLink: { text: "Mentions", href: "/mentions" } } }).status, "ok");
  const missing = evalRule("legal", { html: { legalLink: null } });
  assert.equal(missing.status, "problem");
  assert.match(missing.detail, /Nous n'avons pas trouvé/);
  assert.ok(!missing.detail.toLowerCase().includes("infraction"));
  assert.equal(evalRule("legal", { html: null }).status, "unknown");
  assert.equal(evalRule("legal", { html: { legalLink: null, jsRendered: true } }).status, "unknown");
});

test("Rule contact: ok, problem, unknown and jsRendered", () => {
  assert.equal(evalRule("contact", { html: { phone: true, email: false, form: false, contactLink: null } }).status, "ok");
  assert.equal(
    evalRule("contact", { html: { phone: false, email: false, form: false, contactLink: { text: "Contact", href: "/contact" } } })
      .status,
    "ok",
  );
  assert.equal(
    evalRule("contact", { html: { phone: false, email: false, form: false, contactLink: null } }).status,
    "problem",
  );
  assert.equal(evalRule("contact", { html: null }).status, "unknown");
  assert.equal(
    evalRule("contact", { html: { phone: false, email: false, form: false, contactLink: null, jsRendered: true } }).status,
    "unknown",
  );
});

test("Rule privacy: ok, problem (without accusing anyone), unknown and jsRendered", () => {
  assert.equal(evalRule("privacy", { html: { privacyLink: { text: "Confidentialité", href: "/rgpd" } } }).status, "ok");
  const missing = evalRule("privacy", { html: { privacyLink: null } });
  assert.equal(missing.status, "problem");
  assert.match(missing.detail, /Nous n'avons pas trouvé/);
  assert.ok(!missing.detail.toLowerCase().includes("infraction"));
  assert.equal(evalRule("privacy", { html: null }).status, "unknown");
  assert.equal(evalRule("privacy", { html: { privacyLink: null, jsRendered: true } }).status, "unknown");
});

test("Rule trackers: ok (none, or with a consent tool), improve (without one, never problem), unknown", () => {
  assert.equal(evalRule("trackers", { html: { trackers: [], consentTool: null } }).status, "ok");
  assert.equal(
    evalRule("trackers", { html: { trackers: ["Google Analytics", "Meta Pixel"], consentTool: "Axeptio" } }).status,
    "ok",
  );
  const withoutConsent = evalRule("trackers", {
    html: { trackers: ["Google Analytics", "Meta Pixel", "Hotjar"], consentTool: null },
  });
  assert.equal(withoutConsent.status, "improve");
  assert.deepEqual(withoutConsent.evidence, ["Google Analytics", "Meta Pixel", "Hotjar"]);
  assert.equal(evalRule("trackers", { html: { trackers: null } }).status, "unknown");
});

test("Rule favicon: ok, improve, unknown", () => {
  assert.equal(evalRule("favicon", { html: { favicon: "/favicon.ico" } }).status, "ok");
  assert.equal(evalRule("favicon", { html: { favicon: null } }).status, "improve");
  assert.equal(evalRule("favicon", { html: null }).status, "unknown");
});

test("Truncated page: a link or a contact that was not found can no longer be verified", () => {
  const html = { legalLink: null, privacyLink: null, contactLink: null, phone: false, email: false, form: false, truncated: true };
  for (const id of ["legal", "privacy", "contact"]) {
    assert.equal(evalRule(id, { html }).status, "unknown", id);
  }
  const found = { ...html, legalLink: { text: "Mentions légales", href: "/mentions" } };
  assert.equal(evalRule("legal", { html: found }).status, "ok");
});

test("Partial weight: proves that a page is heavy, never that it is light", () => {
  const facts = (measured, totalBytes) => ({ html: { bytes: 1000 }, resources: { found: 20, measured, totalBytes, items: [] } });
  assert.equal(evalRule("page-weight", facts(4, 200_000)).status, "unknown");
  assert.equal(evalRule("page-weight", facts(4, 9_000_000)).status, "problem");
  assert.equal(evalRule("page-weight", facts(15, 200_000)).status, "ok");
});

test("Image dimensions: singular and plural", () => {
  const detail = (withoutDimensions) => evalRule("image-dimensions", { html: { images: { total: 8, withoutDimensions } } }).detail;
  assert.match(detail(1), /1 image sur 8 n'indique pas ses dimensions/);
  assert.match(detail(3), /3 images sur 8 n'indiquent pas leurs dimensions/);
});
