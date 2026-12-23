import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkUrl, hasExplicitProtocol } from "../lib/guard.js";

describe("guard.js — checkUrl", () => {
  it("accepte les adresses HTTP et HTTPS valides", () => {
    assert.deepEqual(checkUrl("https://boulangerie-dupont.fr"), {
      ok: true,
      url: "https://boulangerie-dupont.fr/",
    });
    assert.deepEqual(checkUrl("http://boulangerie-dupont.fr/horaires?jour=1"), {
      ok: true,
      url: "http://boulangerie-dupont.fr/horaires?jour=1",
    });
  });

  it("ajoute https:// quand le protocole est absent et supprime les fragments", () => {
    assert.equal(hasExplicitProtocol("boulangerie-dupont.fr"), false);
    assert.equal(hasExplicitProtocol("https://boulangerie-dupont.fr"), true);
    assert.deepEqual(checkUrl("  boulangerie-dupont.fr/contact#bas  "), {
      ok: true,
      url: "https://boulangerie-dupont.fr/contact",
    });
  });

  it("normalise les majuscules, le point final et les noms internationaux (IDN)", () => {
    assert.deepEqual(checkUrl("HTTPS://BOULANGERIE-DUPONT.FR./Contact"), {
      ok: true,
      url: "https://boulangerie-dupont.fr/Contact",
    });
    const idn = checkUrl("https://café-mulhouse.fr/menu");
    assert.equal(idn.ok, true);
    assert.equal(idn.url, "https://xn--caf-mulhouse-deb.fr/menu");
  });

  it("autorise uniquement les ports vides, 80 et 443", () => {
    assert.equal(checkUrl("https://boulangerie-dupont.fr:443/").ok, true);
    assert.equal(checkUrl("http://boulangerie-dupont.fr:80/").ok, true);
    assert.equal(checkUrl("https://boulangerie-dupont.fr:80/").ok, true);
    assert.deepEqual(checkUrl("https://boulangerie-dupont.fr:8080/"), {
      ok: false,
      code: "BLOCKED_HOST",
    });
    assert.deepEqual(checkUrl("boulangerie-dupont.fr:3000"), {
      ok: false,
      code: "BLOCKED_HOST",
    });
    assert.deepEqual(checkUrl("http://boulangerie-dupont.fr:22/"), {
      ok: false,
      code: "BLOCKED_HOST",
    });
  });

  it("refuse toute adresse IP (v4, v6, décimale, hexadécimale, octale, raccourcie)", () => {
    const ips = [
      "http://127.0.0.1/",
      "https://127.0.0.1./",
      "http://10.0.0.1/",
      "http://192.168.1.1/",
      "http://169.254.169.254/latest/meta-data/",
      "https://8.8.8.8/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://0x7f.0.0.1/",
      "http://0177.0.0.1/",
      "http://017700000001/",
      "http://127.1/",
      "127.0.0.1",
      "2130706433",
      "http://[::1]/",
      "https://[::ffff:127.0.0.1]/",
      "https://[2001:4860:4860::8888]/",
    ];
    for (const addr of ips) {
      assert.deepEqual(
        checkUrl(addr),
        { ok: false, code: "BLOCKED_HOST" },
        `devrait bloquer ${addr}`,
      );
    }
  });

  it("refuse localhost, les noms sans point, les suffixes privés et constat-web.pages.dev", () => {
    const blocked = [
      "http://localhost/",
      "http://LOCALHOST/",
      "http://localhost./",
      "https://sub.localhost./",
      "localhost",
      "intranet",
      "https://imprimante.local/",
      "https://api.internal/",
      "https://box.lan/",
      "https://nas.home/",
      "https://portail.corp/",
      "https://boutique.test/",
      "https://site.invalid/",
      "https://demo.example/",
      "https://cache.onion/",
      "https://1.0.0.127.in-addr.arpa/",
      "https://constat-web.pages.dev/",
      "https://CONSTAT-WEB.PAGES.DEV./",
      "https://preview.constat-web.pages.dev/",
      "https://café.local/",
    ];
    for (const addr of blocked) {
      assert.deepEqual(
        checkUrl(addr),
        { ok: false, code: "BLOCKED_HOST" },
        `devrait bloquer ${addr}`,
      );
    }
  });

  it("refuse les identifiants, mauvais protocoles, caractères de contrôle et URL trop longues", () => {
    const invalid = [
      "",
      "   ",
      null,
      42,
      "//boulangerie-dupont.fr",
      "ftp://boulangerie-dupont.fr",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/html,<h1>x</h1>",
      "http:boulangerie-dupont.fr",
      "https://user:pass@boulangerie-dupont.fr/",
      "https://user@boulangerie-dupont.fr/",
      "https://@boulangerie-dupont.fr/",
      "https://boulangerie\ndupont.fr/",
      "https://boulangerie dupont.fr/",
      "https://.boulangerie-dupont.fr/",
      "https://boulangerie..dupont.fr/",
      "https://boulangerie-dupont.fr../",
      `https://boulangerie-dupont.fr/${"a".repeat(2050)}`,
    ];
    for (const addr of invalid) {
      assert.deepEqual(
        checkUrl(addr),
        { ok: false, code: "INVALID_URL" },
        `devrait rejeter ${String(addr).slice(0, 60)}`,
      );
    }
  });

  it("permet de refuser l'ajout implicite de protocole pour les redirections et ressources", () => {
    assert.deepEqual(
      checkUrl("boulangerie-dupont.fr", { allowImplicitProtocol: false }),
      { ok: false, code: "INVALID_URL" },
    );
    assert.equal(
      checkUrl("https://boulangerie-dupont.fr/logo.png", { allowImplicitProtocol: false }).ok,
      true,
    );
  });
});
