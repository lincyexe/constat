import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { buildReport } from "../lib/report.js";

// Faits fictifs reproductibles pour le commerce imaginaire « Boulangerie Exemple ».
export const EXAMPLE_FACTS = {
  requestedUrl: "http://boulangerie-exemple.example/",
  finalUrl: "https://boulangerie-exemple.example/",
  fetchedAt: "2026-03-15T09:30:00.000Z",
  status: 200,
  redirects: ["http://boulangerie-exemple.example/"],
  responseMs: 1120,
  httpRedirectsToHttps: true,
  headers: {
    hsts: false,
    nosniff: true,
    frameProtection: null,
    compression: true,
  },
  html: {
    bytes: 48200,
    truncated: false,
    lang: "fr",
    title: "Boulangerie Exemple — Pains au levain, viennoiseries et pâtisseries artisanales à Mulhouse",
    titleCount: 1,
    description: null,
    viewport: "width=device-width, initial-scale=1",
    canonical: "https://boulangerie-exemple.example/",
    robotsMeta: null,
    h1: ["Boulangerie Exemple, pains au levain naturel à Mulhouse"],
    headingLevels: [1, 2, 2, 3, 2, 3],
    og: {
      title: "Boulangerie Exemple à Mulhouse",
      description: "Pains au levain naturel, viennoiseries pur beurre et pâtisseries maison.",
      image: null,
    },
    favicon: "/favicon.ico",
    textLength: 2450,
    images: {
      total: 9,
      missingAlt: 5,
      withoutDimensions: 0,
    },
    links: {
      total: 18,
      withoutName: 1,
    },
    buttons: {
      total: 6,
      withoutName: 1,
    },
    fields: {
      total: 3,
      withoutLabel: 0,
    },
    mixedContent: [],
    legalLink: null,
    privacyLink: null,
    contactLink: {
      text: "Nous contacter",
      href: "/contact/",
    },
    phone: true,
    email: false,
    form: true,
    trackers: ["Google Analytics"],
    consentTool: null,
    generator: "WordPress 6.7",
    jsRendered: false,
  },
  resources: {
    found: 16,
    measured: 14,
    totalBytes: 3307243,
    items: [
      {
        url: "https://boulangerie-exemple.example/wp-content/uploads/vitrine-pains.jpg",
        type: "image",
        bytes: 1468006,
      },
      {
        url: "https://boulangerie-exemple.example/wp-content/uploads/tartes-fraises.jpg",
        type: "image",
        bytes: 1153434,
      },
      {
        url: "https://boulangerie-exemple.example/wp-content/uploads/croissants.jpg",
        type: "image",
        bytes: 295000,
      },
      {
        url: "https://boulangerie-exemple.example/wp-content/uploads/equipe.jpg",
        type: "image",
        bytes: 185000,
      },
      {
        url: "https://boulangerie-exemple.example/wp-content/themes/boulangerie/style.css",
        type: "style",
        bytes: 64200,
      },
      {
        url: "https://boulangerie-exemple.example/wp-content/themes/boulangerie/app.js",
        type: "script",
        bytes: 141603,
      },
    ],
  },
  robotsTxt: true,
  robotsBlocksAll: false,
  sitemap: null,
};

// Le même commerce fictif, en version anglaise. Ses mentions légales sont présentes : hors de
// France et d'Allemagne, leur absence pèserait moins et l'exemple parlerait moins aux lecteurs.
const ENGLISH_NAMES = [
  ["boulangerie-exemple.example", "corner-bakery.example"],
  ["vitrine-pains", "shop-window"],
  ["tartes-fraises", "strawberry-tarts"],
  ["equipe", "our-team"],
  ["themes/boulangerie", "themes/bakery"],
];

export const EXAMPLE_FACTS_EN = {
  ...JSON.parse(ENGLISH_NAMES.reduce((text, [from, to]) => text.replaceAll(from, to), JSON.stringify(EXAMPLE_FACTS))),
};
Object.assign(EXAMPLE_FACTS_EN.html, {
  lang: "en",
  title: "Corner Bakery | Sourdough bread, pastries and birthday cakes baked every morning in Portland",
  h1: ["Corner Bakery, naturally leavened bread in Portland"],
  og: { title: "Corner Bakery", description: "Sourdough bread, butter pastries and homemade cakes.", image: null },
  contactLink: { text: "Contact us", href: "/contact/" },
  legalLink: { text: "Terms", href: "/terms/" },
});

export function generateExampleReport(lang = "fr") {
  return buildReport(lang === "en" ? EXAMPLE_FACTS_EN : EXAMPLE_FACTS, { demo: true, lang });
}

export function formatExampleJson(lang = "fr") {
  return `${JSON.stringify(generateExampleReport(lang), null, 2)}\n`;
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && resolve(process.argv[1]) === currentFile) {
  const rootDir = resolve(dirname(currentFile), "..");
  for (const [lang, name] of [["fr", "example.fr.json"], ["en", "example.en.json"]]) {
    const outPath = resolve(rootDir, "web/data", name);
    writeFileSync(outPath, formatExampleJson(lang), "utf8");
    console.log(`Exemple généré : ${outPath}`);
  }
}
