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
} from "../lib/rules/google.js";
import { getAdvice, getTexts, renderDetail } from "../lib/i18n/index.js";
import { makeGoodFacts } from "./fixtures/facts.js";

const EXPECTED_RULES = [
  ["https", "securite", 3],
  ["https-redirect", "securite", 2],
  ["mixed-content", "securite", 2],
  ["hsts", "securite", 1],
  ["nosniff", "securite", 1],
  ["frame-protection", "securite", 1],
  ["viewport", "mobile", 3],
  ["page-weight", "mobile", 2],
  ["heavy-images", "mobile", 2],
  ["response-time", "mobile", 2],
  ["compression", "mobile", 1],
  ["image-dimensions", "mobile", 1],
  ["indexable", "google", 3],
  ["title", "google", 3],
  ["description", "google", 2],
  ["h1", "google", 1],
  ["social-preview", "google", 1],
  ["sitemap", "google", 1],
  ["lang", "accessibilite", 1],
  ["image-alt", "accessibilite", 2],
  ["headings", "accessibilite", 1],
  ["link-names", "accessibilite", 2],
  ["field-labels", "accessibilite", 2],
  ["legal", "confiance", 3],
  ["contact", "confiance", 2],
  ["privacy", "confiance", 2],
  ["trackers", "confiance", 2],
  ["favicon", "confiance", 1],
];

const ALL_STATUSES = ["ok", "improve", "problem", "unknown"];
const VALID_EFFORTS = new Set(["rapide", "moyen", "long"]);
const VALID_WHO = new Set(["vous", "prestataire"]);

// Une règle rend une clé de texte : on la traduit en français pour lire ce que verra l'utilisateur.
function evalRule(id, overrides) {
  const result = RULES_BY_ID[id].evaluate(makeGoodFacts(overrides));
  return { ...result, detail: renderDetail(result.detail, "fr") };
}

test("Catalogue conforme au contrat : 28 règles, catégories et poids exacts", () => {
  assert.equal(ALL_RULES.length, 28);
  const actual = ALL_RULES.map((rule) => [rule.id, rule.category, rule.weight]);
  assert.deepEqual(actual, EXPECTED_RULES);
});

test("Conseils complets et conformes pour chaque règle et chaque statut", () => {
  for (const [rule, lang] of ALL_RULES.flatMap((item) => [[item, "fr"], [item, "en"]])) {
    const texts = getTexts(lang);
    assert.equal(Object.keys(texts.advice).length, 28);
    for (const status of ALL_STATUSES) {
      const advice = getAdvice(texts, rule.id, status);
      assert.equal(typeof advice.title, "string");
      assert.ok(advice.title.length > 0, `${rule.id}.${status} doit avoir un titre`);
      assert.ok(
        advice.title.length <= 60,
        `Titre trop long (${advice.title.length} > 60) pour ${rule.id}.${status} : "${advice.title}"`,
      );
      assert.ok(advice.why.length > 10, `${rule.id} doit expliquer le pourquoi`);
      assert.ok(advice.fix.length > 10, `${rule.id} doit expliquer comment corriger`);
      assert.ok(VALID_EFFORTS.has(advice.effort), `Effort invalide pour ${rule.id}`);
      assert.ok(VALID_WHO.has(advice.who), `Destinataire invalide pour ${rule.id}`);

      const combined = `${advice.title} ${advice.why} ${advice.fix}`.toLowerCase();
      assert.ok(!combined.includes("infraction"), `${rule.id} ne doit jamais affirmer une infraction`);
      assert.ok(!combined.includes("premier sur google"), `${rule.id} ne doit jamais promettre la 1re place`);
    }
  }
});

// --- Catégorie Sécurité ---

test("Règle https : ok, problem, unknown", () => {
  assert.equal(evalRule("https", { finalUrl: "https://site.example/" }).status, "ok");
  assert.equal(evalRule("https", { finalUrl: "http://site.example/" }).status, "problem");
  assert.equal(evalRule("https", { finalUrl: null }).status, "unknown");
  assert.equal(evalRule("https", { finalUrl: "pas-une-url" }).status, "unknown");
});

test("Règle https-redirect : ok, problem, unknown", () => {
  assert.equal(evalRule("https-redirect", { httpRedirectsToHttps: true }).status, "ok");
  assert.equal(evalRule("https-redirect", { httpRedirectsToHttps: false }).status, "problem");
  assert.equal(evalRule("https-redirect", { httpRedirectsToHttps: null }).status, "unknown");
});

test("Règle mixed-content : ok, problem (tableau et nombre), unknown", () => {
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

test("Règles d'en-têtes sécurité (hsts, nosniff, frame-protection)", () => {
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

// --- Catégorie Mobile et vitesse ---

test("Règle viewport : ok, improve, problem, unknown", () => {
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

test("Règle page-weight : seuils exacts à 1,5 Mo et 4 Mo + unknown", () => {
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

test("Règle heavy-images : seuils exacts à 500 Ko et 1 Mo, aucune image et unknown", () => {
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

test("Règle response-time : seuils exacts à 800 ms et 1 800 ms + unknown", () => {
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_OK_MAX }).status, "ok");
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_OK_MAX + 1 }).status, "improve");
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_IMPROVE_MAX }).status, "improve");
  assert.equal(evalRule("response-time", { responseMs: RESPONSE_IMPROVE_MAX + 1 }).status, "problem");
  assert.equal(evalRule("response-time", { responseMs: null }).status, "unknown");
});

test("Règle compression : ok, improve, unknown", () => {
  assert.equal(evalRule("compression", { headers: { compression: true } }).status, "ok");
  assert.equal(evalRule("compression", { headers: { compression: false } }).status, "improve");
  assert.equal(evalRule("compression", { headers: { compression: null } }).status, "unknown");
});

test("Règle image-dimensions : ok, aucune image, improve, unknown et jsRendered", () => {
  assert.equal(evalRule("image-dimensions", { html: { images: { total: 3, withoutDimensions: 0 } } }).status, "ok");
  const zero = evalRule("image-dimensions", { html: { images: { total: 0, withoutDimensions: 0 } } });
  assert.equal(zero.status, "ok");
  assert.match(zero.detail, /Aucune image/);
  assert.equal(evalRule("image-dimensions", { html: { images: { total: 3, withoutDimensions: 1 } } }).status, "improve");
  assert.equal(evalRule("image-dimensions", { html: { images: null } }).status, "unknown");
  assert.equal(evalRule("image-dimensions", { html: { jsRendered: true } }).status, "unknown");
});

// --- Catégorie Visibilité sur Google ---

test("Règle indexable : ok, problem (robots.txt ou noindex), unknown", () => {
  assert.equal(evalRule("indexable", { robotsBlocksAll: false, html: { robotsMeta: "index, follow" } }).status, "ok");
  assert.equal(evalRule("indexable", { robotsBlocksAll: true, html: { robotsMeta: null } }).status, "problem");
  assert.equal(evalRule("indexable", { robotsBlocksAll: false, html: { robotsMeta: "noindex, nofollow" } }).status, "problem");
  assert.equal(evalRule("indexable", { robotsBlocksAll: null, html: { robotsMeta: "noindex" } }).status, "problem");
  assert.equal(evalRule("indexable", { robotsBlocksAll: null, html: { robotsMeta: null } }).status, "unknown");
});

test("Règle title : seuils exacts à 15 et 65 caractères, doublons, absent, unknown", () => {
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MIN - 1), titleCount: 1 } }).status, "improve");
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MIN), titleCount: 1 } }).status, "ok");
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MAX), titleCount: 1 } }).status, "ok");
  assert.equal(evalRule("title", { html: { title: "a".repeat(TITLE_MAX + 1), titleCount: 1 } }).status, "improve");
  assert.equal(evalRule("title", { html: { title: "Boulangerie Exemple Mulhouse", titleCount: 2 } }).status, "improve");
  assert.equal(evalRule("title", { html: { title: null, titleCount: 0 } }).status, "problem");
  assert.equal(evalRule("title", { html: null }).status, "unknown");
});

test("Règle description : seuils exacts à 70 et 170 caractères, absent, unknown", () => {
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MIN - 1) } }).status, "improve");
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MIN) } }).status, "ok");
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MAX) } }).status, "ok");
  assert.equal(evalRule("description", { html: { description: "a".repeat(DESCRIPTION_MAX + 1) } }).status, "improve");
  assert.equal(evalRule("description", { html: { description: null } }).status, "problem");
  assert.equal(evalRule("description", { html: null }).status, "unknown");
});

test("Règle h1 : ok, improve, problem, unknown et jsRendered", () => {
  assert.equal(evalRule("h1", { html: { h1: ["Titre principal"] } }).status, "ok");
  assert.equal(evalRule("h1", { html: { h1: ["Titre 1", "Titre 2"] } }).status, "improve");
  assert.equal(evalRule("h1", { html: { h1: [] } }).status, "problem");
  assert.equal(evalRule("h1", { html: { h1: null } }).status, "unknown");
  assert.equal(evalRule("h1", { html: { h1: [], jsRendered: true } }).status, "unknown");
});

test("Règle social-preview : ok, improve (partiel et vide), unknown", () => {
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

test("Règle sitemap : ok, improve, unknown", () => {
  assert.equal(evalRule("sitemap", { sitemap: true }).status, "ok");
  assert.equal(evalRule("sitemap", { sitemap: false }).status, "improve");
  assert.equal(evalRule("sitemap", { sitemap: null }).status, "unknown");
});

// --- Catégorie Accessibilité ---

test("Règle lang : ok, improve, problem, unknown", () => {
  assert.equal(evalRule("lang", { html: { lang: "fr" } }).status, "ok");
  assert.equal(evalRule("lang", { html: { lang: "fr-FR" } }).status, "ok");
  assert.equal(evalRule("lang", { html: { lang: "français" } }).status, "improve");
  assert.equal(evalRule("lang", { html: { lang: null } }).status, "problem");
  assert.equal(evalRule("lang", { html: null }).status, "unknown");
});

test("Règle image-alt : ok, aucune image, improve, problem, unknown et jsRendered", () => {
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

test("Règle headings : ok, improve, problem, unknown et jsRendered", () => {
  assert.equal(evalRule("headings", { html: { headingLevels: [1, 2, 2, 3, 2] } }).status, "ok");
  assert.equal(evalRule("headings", { html: { headingLevels: [1, 3] } }).status, "improve");
  assert.equal(evalRule("headings", { html: { headingLevels: [] } }).status, "problem");
  assert.equal(evalRule("headings", { html: { headingLevels: null } }).status, "unknown");
  assert.equal(evalRule("headings", { html: { headingLevels: [], jsRendered: true } }).status, "unknown");
});

test("Règle link-names : ok, aucun lien, improve, problem, unknown et jsRendered", () => {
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

test("Règle field-labels : ok, aucun champ, improve, problem, unknown et jsRendered", () => {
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

// --- Catégorie Confiance ---

test("Règle legal : ok, problem (sans accuser d'infraction), unknown et jsRendered", () => {
  assert.equal(evalRule("legal", { html: { legalLink: { text: "Mentions", href: "/mentions" } } }).status, "ok");
  const missing = evalRule("legal", { html: { legalLink: null } });
  assert.equal(missing.status, "problem");
  assert.match(missing.detail, /Nous n'avons pas trouvé/);
  assert.ok(!missing.detail.toLowerCase().includes("infraction"));
  assert.equal(evalRule("legal", { html: null }).status, "unknown");
  assert.equal(evalRule("legal", { html: { legalLink: null, jsRendered: true } }).status, "unknown");
});

test("Règle contact : ok, problem, unknown et jsRendered", () => {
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

test("Règle privacy : ok, problem (sans accuser d'infraction), unknown et jsRendered", () => {
  assert.equal(evalRule("privacy", { html: { privacyLink: { text: "Confidentialité", href: "/rgpd" } } }).status, "ok");
  const missing = evalRule("privacy", { html: { privacyLink: null } });
  assert.equal(missing.status, "problem");
  assert.match(missing.detail, /Nous n'avons pas trouvé/);
  assert.ok(!missing.detail.toLowerCase().includes("infraction"));
  assert.equal(evalRule("privacy", { html: null }).status, "unknown");
  assert.equal(evalRule("privacy", { html: { privacyLink: null, jsRendered: true } }).status, "unknown");
});

test("Règle trackers : ok (aucun ou avec bandeau), improve (sans bandeau, jamais problem), unknown", () => {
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

test("Règle favicon : ok, improve, unknown", () => {
  assert.equal(evalRule("favicon", { html: { favicon: "/favicon.ico" } }).status, "ok");
  assert.equal(evalRule("favicon", { html: { favicon: null } }).status, "improve");
  assert.equal(evalRule("favicon", { html: null }).status, "unknown");
});

test("Page coupée : un lien ou un contact non trouvé devient non vérifiable", () => {
  const html = { legalLink: null, privacyLink: null, contactLink: null, phone: false, email: false, form: false, truncated: true };
  for (const id of ["legal", "privacy", "contact"]) {
    assert.equal(evalRule(id, { html }).status, "unknown", id);
  }
  const found = { ...html, legalLink: { text: "Mentions légales", href: "/mentions" } };
  assert.equal(evalRule("legal", { html: found }).status, "ok");
});

test("Poids partiel : prouve qu'une page est lourde, jamais qu'elle est légère", () => {
  const facts = (measured, totalBytes) => ({ html: { bytes: 1000 }, resources: { found: 20, measured, totalBytes, items: [] } });
  assert.equal(evalRule("page-weight", facts(4, 200_000)).status, "unknown");
  assert.equal(evalRule("page-weight", facts(4, 9_000_000)).status, "problem");
  assert.equal(evalRule("page-weight", facts(15, 200_000)).status, "ok");
});

test("Dimensions des images : accord au singulier et au pluriel", () => {
  const detail = (withoutDimensions) => evalRule("image-dimensions", { html: { images: { total: 8, withoutDimensions } } }).detail;
  assert.match(detail(1), /1 image sur 8 n'indique pas ses dimensions/);
  assert.match(detail(3), /3 images sur 8 n'indiquent pas leurs dimensions/);
});
