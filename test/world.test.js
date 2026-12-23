// Sites du monde entier : reconnaître les bons liens et les bons numéros, sans se tromper de lien.

import assert from "node:assert/strict";
import { test } from "node:test";
import { matchContactLink, matchLegalLink, matchPrivacyLink, normalizeForMatch } from "../lib/patterns.js";
import { hasPhone } from "../lib/phone.js";
import { buildReport } from "../lib/report.js";
import { makeGoodFacts } from "./fixtures/facts.js";

const matches = (matcher, text, href = "/page") => matcher(normalizeForMatch(text), normalizeForMatch(href), false);

function check(matcher, accepted, refused) {
  for (const [text, href] of accepted) assert.equal(matches(matcher, text, href), true, `à reconnaître : ${text} ${href ?? ""}`);
  for (const [text, href] of refused) assert.equal(matches(matcher, text, href), false, `à écarter : ${text} ${href ?? ""}`);
}

test("Pages légales", () => {
  check(matchLegalLink, [
    ["Mentions légales"], ["Terms"], ["Terms of Service"], ["Terms of Use"], ["Terms & Conditions"], ["Terms and conditions"],
    ["Legal"], ["Legal notice"], ["Imprint"], ["Impressum"], ["AGB"], ["Aviso legal"], ["Términos y condiciones"],
    ["Note legali"], ["Termos de uso"], ["Algemene voorwaarden"], ["Read this", "/legal/"], ["ToS", "https://a.com/tos"],
  ], [
    ["Legal advice for startups"], ["Long-term rentals"], ["Payment terms explained by our team of experts for you"],
    ["About"], ["Paralegal jobs"], ["Blog", "/blog/illegal-streaming"], ["Home", "https://legal.example.com/"],
  ]);
});

test("Pages de confidentialité", () => {
  check(matchPrivacyLink, [
    ["Politique de confidentialité"], ["Privacy"], ["Privacy Policy"], ["Privacy notice"], ["Datenschutz"],
    ["Datenschutzerklärung"], ["Política de privacidad"], ["Informativa sulla privacy"], ["Política de privacidade"],
    ["Privacybeleid"], ["Privacyverklaring"], ["Your data", "/privacy-policy"],
  ], [["Cookie Policy"], ["Cookies"], ["Private events"], ["Privileges"], ["Data center"]]);
});

test("Pages de contact", () => {
  check(matchContactLink, [
    ["Contact"], ["Contact us"], ["Contact sales"], ["Get in touch"], ["Kontakt"], ["Contacto"], ["Contatti"], ["Contato"],
    ["Contactez-nous"], ["Neem contact op"], ["Write to us"], ["Help", "/contact-us"],
  ], [
    ["Maybe"], ["Contact lenses for sale in our online shop, with free delivery"], ["Contactless payment"],
    ["Free, open-source app for your email, calendars and contacts", "/thunderbird"],
  ]);
});

test("Numéros de téléphone internationaux", () => {
  for (const text of ["+44 20 7946 0958", "Call +1 (555) 123-4567 today", "+49 30 901820", "+34 912 345 678", "+33 3 89 00 00 00", "+81-3-1234-5678"]) {
    assert.equal(hasPhone(text), true, text);
  }
  for (const text of ["+100% cotton", "+25 000 customers", "+2026", "UTC+02:00", "a+12345678901b", "1+1234567890123456789", "+3.14159265"]) {
    assert.equal(hasPhone(text), false, text);
  }
});

test("Une page légale manquante est grave en France, en Allemagne et en Autriche, sinon à améliorer", () => {
  const status = (finalUrl, lang, reportLang = "en") =>
    buildReport(makeGoodFacts({ finalUrl, html: { lang, legalLink: null } }), { lang: reportLang })
      .findings.find(({ id }) => id === "legal").status;
  assert.equal(status("https://shop.com/", "en"), "improve");
  assert.equal(status("https://shop.com/", "en", "fr"), "improve");
  assert.equal(status("https://shop.com/", "fr-FR"), "problem");
  assert.equal(status("https://shop.de/", "en"), "problem");
  assert.equal(status("https://shop.at/", null), "problem");
  assert.equal(status("https://fromage.com/", "fy"), "improve");
});
