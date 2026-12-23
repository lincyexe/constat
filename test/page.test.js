import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractPageFacts } from "../lib/page.js";
import { hasEmailAddress } from "../lib/patterns.js";
import { hasFrenchPhone } from "../lib/phone.js";

describe("page.js — extractPageFacts (Node pur)", () => {
  it("extrait les métadonnées, titres, images, accessibilité, liens et ressources", () => {
    const html = `<!doctype html>
      <html lang="fr-FR">
      <head>
        <base href="https://commerce.fr/boutique/">
        <title>Premi&egrave;re balise titre</title>
        <title>Seconde balise titre</title>
        <meta name="description" content="Description de la boutique.">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="robots" content="index, follow">
        <meta property="og:title" content="OG Titre">
        <meta property="og:description" content="OG Desc">
        <meta property="og:image" content="img/og.png">
        <link rel="canonical" href="accueil">
        <link rel="apple-touch-icon" href="/apple.png">
        <link rel="icon" href="/fav.ico">
        <link rel="stylesheet" href="css/app.css">
      </head>
      <body>
        <h1><img src="img/logo.png" alt="Boulangerie Martin" width="120" height="40"></h1>
        <h2>Horaires</h2>
        <h4>Saut de niveau</h4>
        <a href="/promo" aria-labelledby="id-1 id-2"></a>
        <span id="id-1">Offre</span>
        <span id="id-2" aria-label="spéciale">ignoré</span>
        <span id="inutile">Texte jamais cité</span>
        <a href="/mentions-l%C3%A9gales">Mentions l&eacute;gales</a>
        <a href="/rgpd">Donn&eacute;es personnelles</a>
        <a href="/coordonnees">Nos coordonn&eacute;es</a>
        <button aria-labelledby="id-1"></button>
        <button></button>
        <form>
          <input id="tel" type="tel">
          <label for="tel">T&eacute;l&eacute;phone</label>
          <label><input type="text"> Nom</label>
          <select name="sujet"><option>A</option></select>
        </form>
        <img src="http://cdn.commerce.fr/mixte.jpg" alt="" width="200px" height="100px">
        <img srcset="img/w_300,c_fit/a.jpg 300w, img/w_600,c_fit/a.jpg 600w">
        <script>gtag('config', 'G-123456');</script>
        <div id="onetrust-consent-sdk"></div>
      </body>
      </html>`;

    const res = extractPageFacts(html, {
      finalUrl: "https://commerce.fr/",
      xRobotsTag: "noarchive",
      bytes: Buffer.byteLength(html),
      truncated: false,
    });

    assert.equal(res.refused, false);
    const h = res.html;
    assert.equal(h.lang, "fr-FR");
    assert.equal(h.title, "Première balise titre");
    assert.equal(h.titleCount, 2);
    assert.equal(h.description, "Description de la boutique.");
    assert.equal(h.canonical, "https://commerce.fr/boutique/accueil");
    assert.equal(h.robotsMeta, "index, follow, noarchive");
    assert.equal(h.favicon, "https://commerce.fr/fav.ico");
    assert.equal(h.og.image, "https://commerce.fr/boutique/img/og.png");
    assert.deepEqual(h.h1, ["Boulangerie Martin"]);
    assert.deepEqual(h.headingLevels, [1, 2, 4]);
    assert.deepEqual(h.images, { total: 3, missingAlt: 1, withoutDimensions: 1 });
    assert.deepEqual(h.links, { total: 4, withoutName: 0 });
    assert.deepEqual(h.buttons, { total: 2, withoutName: 1 });
    assert.deepEqual(h.fields, { total: 3, withoutLabel: 1 });
    assert.equal(h.mixedContent, 1);
    assert.equal(h.legalLink?.text, "Mentions légales");
    assert.equal(h.privacyLink?.text, "Données personnelles");
    assert.equal(h.contactLink?.text, "Nos coordonnées");
    assert.deepEqual(h.trackers, ["Google Analytics"]);
    assert.equal(h.consentTool, "OneTrust");
    assert.equal(h.form, false);

    assert.ok(res.resources.some((r) => r.url === "https://commerce.fr/boutique/img/w_300,c_fit/a.jpg"));
    assert.ok(res.resources.some((r) => r.url === "https://commerce.fr/boutique/css/app.css"));
  });

  it("détecte les téléphones français et adresses e-mail sans faux positifs évidents", () => {
    for (const ok of [
      "Appelez le 03 89 45 67 89",
      "Mobile : 06.12.34.56.78",
      "Fax : 01-23-45-67-89",
      "Direct 0612345678.",
      "Intl +33 6 12 34 56 78",
      "Intl +33 (0)3 89 45 67 89",
      "Intl 00 33 1 23 45 67 89",
      "Espace insécable 03\u00a089\u202f45\u00a067\u00a089",
    ]) {
      assert.equal(hasFrenchPhone(ok), true, `devrait détecter : ${ok}`);
    }

    for (const ko of [
      "SIRET 01234567891234",
      "Code 00 12 34 56 78",
      "Prix 12,50 €",
      "Année 2026",
    ]) {
      assert.equal(hasFrenchPhone(ko), false, `ne devrait pas détecter : ${ko}`);
    }

    assert.equal(hasEmailAddress("Contact : bonjour@boulangerie-dupont.fr !"), true);
    assert.equal(hasEmailAddress("Pas d'arobase ici"), false);
    assert.equal(hasEmailAddress("invalide@domaine"), false);
    assert.equal(hasEmailAddress("@domaine.fr"), false);

    const pageWithNbsp = extractPageFacts(
      "<!doctype html><body><p>Tél : 03&nbsp;89&nbsp;45&nbsp;67&nbsp;89</p></body>",
      { finalUrl: "https://ex.fr/" },
    );
    assert.equal(pageWithNbsp.html.phone, true);
    assert.equal(pageWithNbsp.html.email, false);
  });

  it("compte textLength exactement jusqu'à 5 000 puis plafonne à 5 000", () => {
    const shortHtml =
      "<!doctype html><head><title>Ignoré</title></head>" +
      "<body><script>const x='ignoré';</script><p>Bonjour   le\nmonde</p></body>";
    const shortRes = extractPageFacts(shortHtml, { finalUrl: "https://ex.fr/" });
    assert.equal(shortRes.html.textLength, "Bonjour le monde".length);

    const longHtml = `<!doctype html><body><p>${"abcdefghij ".repeat(700)}</p></body>`;
    const longRes = extractPageFacts(longHtml, { finalUrl: "https://ex.fr/" });
    assert.equal(longRes.html.textLength, 5000);
  });

  it("détecte les pages anti-robot et les pages jsRendered", () => {
    const cf = extractPageFacts(
      '<html><head><title>Just a moment...</title></head><body><p>Vérification</p></body></html>',
      { finalUrl: "https://ex.fr/" },
    );
    assert.equal(cf.refused, true);

    const spa = extractPageFacts(
      '<html><body><div id="root"></div><noscript>Activer JS</noscript><script type="module" src="/app.js"></script></body></html>',
      { finalUrl: "https://ex.fr/" },
    );
    assert.equal(spa.refused, false);
    assert.equal(spa.html.jsRendered, true);
  });

  it("reste linéaire (< 500 ms) sur des pages hostiles de 1 Mo", () => {
    const ONE_MB = 1024 * 1024;
    const cases = [
      ["'<' répété 1 Mo", "<".repeat(ONE_MB)],
      ["commentaire ouvert 1 Mo", "<!doctype html><body><!--" + "x".repeat(ONE_MB)],
      ["attributs sans fin 1 Mo", "<div " + 'data-a="1" '.repeat(100000) + ">"],
      ["100 000 <div> imbriqués", "<div>".repeat(100000)],
      ["100 000 <a> imbriqués", '<a href="/x">'.repeat(100000) + '<img src="/i.jpg" alt="ok">'],
      ["guillemet jamais fermé 1 Mo", '<a href="' + "a".repeat(ONE_MB)],
      ["1 Mo de 'a' sans '@' (e-mail)", `<p>${"a".repeat(ONE_MB)}</p>`],
      ["1 Mo de '01 ' répété (téléphone)", `<p>${"01 ".repeat(340000)}</p>`],
    ];

    for (const [label, payload] of cases) {
      const start = performance.now();
      const res = extractPageFacts(payload, {
        finalUrl: "https://hostile.fr/",
        bytes: payload.length,
        truncated: false,
      });
      const elapsed = performance.now() - start;
      assert.equal(typeof res.html.textLength, "number");
      assert.ok(
        elapsed < 500,
        `${label} a pris ${elapsed.toFixed(1)} ms (attendu < 500 ms)`,
      );
    }
  });
});

it("Un <h1> mal fermé s'arrête à la fin de titre suivante, comme dans un navigateur", () => {
  const { html: facts } = extractPageFacts("<body><h1>Ma boutique</h2><p>Tout le reste</p></body>", { finalUrl: "https://a.fr/" });
  assert.deepEqual(facts.h1, ["Ma boutique"]);
});

it("Un lien masqué aux lecteurs vocaux n'est pas compté sans nom", () => {
  const html = '<body><a href="/1" aria-hidden="true"></a><a href="/2"></a><button aria-hidden="true"></button></body>';
  const { html: facts } = extractPageFacts(html, { finalUrl: "https://a.fr/" });
  assert.equal(facts.links.withoutName, 1);
  assert.equal(facts.buttons.withoutName, 0);
});
