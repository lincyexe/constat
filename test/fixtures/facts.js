// Jeux de faits réutilisables pour les tests unitaires.

export function makeGoodFacts(overrides = {}) {
  const base = {
    requestedUrl: "https://commerce-test.example/",
    finalUrl: "https://commerce-test.example/",
    fetchedAt: "2026-03-15T10:00:00.000Z",
    status: 200,
    redirects: [],
    responseMs: 320,
    httpRedirectsToHttps: true,
    headers: {
      hsts: true,
      nosniff: true,
      frameProtection: true,
      compression: true,
    },
    html: {
      bytes: 25000,
      truncated: false,
      lang: "fr",
      title: "Boulangerie Test — Pains au levain à Mulhouse",
      titleCount: 1,
      description:
        "Découvrez nos pains au levain naturel, viennoiseries pur beurre et pâtisseries maison au centre-ville de Mulhouse, du mardi au dimanche.",
      viewport: "width=device-width, initial-scale=1",
      canonical: "https://commerce-test.example/",
      robotsMeta: null,
      h1: ["Boulangerie Test à Mulhouse"],
      headingLevels: [1, 2, 2, 3],
      og: {
        title: "Boulangerie Test à Mulhouse",
        description: "Pains au levain naturel et pâtisseries maison.",
        image: "https://commerce-test.example/partage.jpg",
      },
      favicon: "/favicon.ico",
      textLength: 1800,
      images: {
        total: 4,
        missingAlt: 0,
        withoutDimensions: 0,
      },
      links: {
        total: 12,
        withoutName: 0,
      },
      buttons: {
        total: 3,
        withoutName: 0,
      },
      fields: {
        total: 2,
        withoutLabel: 0,
      },
      mixedContent: [],
      legalLink: { text: "Mentions légales", href: "/mentions-legales" },
      privacyLink: { text: "Confidentialité", href: "/confidentialite" },
      contactLink: { text: "Contact", href: "/contact" },
      phone: true,
      email: true,
      form: true,
      trackers: [],
      consentTool: null,
      generator: null,
      jsRendered: false,
    },
    resources: {
      found: 6,
      measured: 6,
      totalBytes: 420000,
      items: [
        { url: "https://commerce-test.example/vitrine.webp", type: "image", bytes: 180000 },
        { url: "https://commerce-test.example/pains.webp", type: "image", bytes: 140000 },
        { url: "https://commerce-test.example/style.css", type: "style", bytes: 45000 },
        { url: "https://commerce-test.example/app.js", type: "script", bytes: 55000 },
      ],
    },
    robotsTxt: true,
    robotsBlocksAll: false,
    sitemap: true,
  };

  return {
    ...base,
    ...overrides,
    headers:
      overrides.headers === null
        ? null
        : { ...base.headers, ...(overrides.headers || {}) },
    html:
      overrides.html === null
        ? null
        : {
            ...base.html,
            ...(overrides.html || {}),
            og:
              overrides.html?.og === null
                ? null
                : { ...base.html.og, ...(overrides.html?.og || {}) },
            images:
              overrides.html?.images === null
                ? null
                : { ...base.html.images, ...(overrides.html?.images || {}) },
            links:
              overrides.html?.links === null
                ? null
                : { ...base.html.links, ...(overrides.html?.links || {}) },
            buttons:
              overrides.html?.buttons === null
                ? null
                : { ...base.html.buttons, ...(overrides.html?.buttons || {}) },
            fields:
              overrides.html?.fields === null
                ? null
                : { ...base.html.fields, ...(overrides.html?.fields || {}) },
          },
    resources:
      overrides.resources === null
        ? null
        : { ...base.resources, ...(overrides.resources || {}) },
  };
}

export function makeAllNullFacts() {
  return {
    requestedUrl: null,
    finalUrl: null,
    fetchedAt: null,
    status: null,
    redirects: null,
    responseMs: null,
    httpRedirectsToHttps: null,
    headers: {
      hsts: null,
      nosniff: null,
      frameProtection: null,
      compression: null,
    },
    html: {
      bytes: null,
      truncated: null,
      lang: null,
      title: null,
      titleCount: null,
      description: null,
      viewport: null,
      canonical: null,
      robotsMeta: null,
      h1: null,
      headingLevels: null,
      og: null,
      favicon: null,
      textLength: null,
      images: null,
      links: null,
      buttons: null,
      fields: null,
      mixedContent: null,
      legalLink: null,
      privacyLink: null,
      contactLink: null,
      phone: null,
      email: null,
      form: null,
      trackers: null,
      consentTool: null,
      generator: null,
      jsRendered: null,
    },
    resources: {
      found: null,
      measured: null,
      totalBytes: null,
      items: null,
    },
    robotsTxt: null,
    robotsBlocksAll: null,
    sitemap: null,
  };
}
