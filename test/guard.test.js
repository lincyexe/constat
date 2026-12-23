import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkUrl, hasExplicitProtocol } from "../lib/guard.js";

describe("guard.js — checkUrl", () => {
  it("accepts valid HTTP and HTTPS addresses", () => {
    assert.deepEqual(checkUrl("https://boulangerie-dupont.fr"), {
      ok: true,
      url: "https://boulangerie-dupont.fr/",
    });
    assert.deepEqual(checkUrl("http://boulangerie-dupont.fr/horaires?jour=1"), {
      ok: true,
      url: "http://boulangerie-dupont.fr/horaires?jour=1",
    });
  });

  it("adds https:// when the protocol is missing and removes fragments", () => {
    assert.equal(hasExplicitProtocol("boulangerie-dupont.fr"), false);
    assert.equal(hasExplicitProtocol("https://boulangerie-dupont.fr"), true);
    assert.deepEqual(checkUrl("  boulangerie-dupont.fr/contact#bas  "), {
      ok: true,
      url: "https://boulangerie-dupont.fr/contact",
    });
  });

  it("normalizes uppercase letters, the trailing dot and international names (IDN)", () => {
    assert.deepEqual(checkUrl("HTTPS://BOULANGERIE-DUPONT.FR./Contact"), {
      ok: true,
      url: "https://boulangerie-dupont.fr/Contact",
    });
    const idn = checkUrl("https://café-mulhouse.fr/menu");
    assert.equal(idn.ok, true);
    assert.equal(idn.url, "https://xn--caf-mulhouse-deb.fr/menu");
  });

  it("only allows empty ports, 80 and 443", () => {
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

  it("refuses any IP address (v4, v6, decimal, hexadecimal, octal, shortened)", () => {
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

  it("refuses localhost, names without a dot, private suffixes and constat-web.pages.dev", () => {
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

  it("refuses credentials, wrong protocols, control characters and overlong URLs", () => {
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

  it("can refuse to add a protocol implicitly for redirects and resources", () => {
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
