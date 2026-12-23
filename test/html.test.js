import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseHtml, decodeHtmlEntities } from "../lib/html.js";

function collectTokens(html, options) {
  const opens = [];
  const closes = [];
  const texts = [];
  const raws = [];

  parseHtml(
    html,
    {
      onOpenTag(tag, attrs, selfClosing) {
        opens.push({ tag, attrs: attrs.toObject(), selfClosing });
      },
      onCloseTag(tag) {
        closes.push(tag);
      },
      onText(text) {
        texts.push(text);
      },
      onRawText(tag, text) {
        raws.push({ tag, text });
      },
    },
    options,
  );

  return { opens, closes, texts, raws };
}

describe("html.js — one-pass tag reader", () => {
  it("ignores comments (closed, short and unclosed), doctype, CDATA and <?...?>", () => {
    const html =
      '<!DOCTYPE html><?xml version="1.0"?>' +
      '<!-- commentaire <b>ignoré</b> -->' +
      '<!--><!--->' +
      '<![CDATA[<i>pas une balise</i>]]>' +
      '<p>Visible</p>' +
      '<!-- commentaire jamais fermé <a href="/non">caché</a>';

    const { opens, closes, texts } = collectTokens(html);
    assert.deepEqual(opens.map((o) => o.tag), ["p"]);
    assert.deepEqual(closes, ["p"]);
    assert.deepEqual(texts, ["Visible"]);
  });

  it("handles an unclosed CDATA block at the end of the document", () => {
    const { opens, texts } = collectTokens("<p>Avant</p><![CDATA[<div>jamais fermé");
    assert.deepEqual(opens.map((o) => o.tag), ["p"]);
    assert.deepEqual(texts, ["Avant"]);
  });

  it("reads attributes (double quotes, single quotes, no quotes, booleans, case, duplicates, '>' inside quotes)", () => {
    const html =
      `<A HREF="/premier" href="/second" Title = "1 > 0" data-s='a > b' width=800 disabled alt="">` +
      `Lien</A><IMG SRC="/a.jpg" ALT="Logo"/>`;

    const { opens, closes, texts } = collectTokens(html);
    assert.equal(opens.length, 2);

    assert.equal(opens[0].tag, "a");
    assert.equal(opens[0].selfClosing, false);
    assert.deepEqual(opens[0].attrs, {
      href: "/premier",
      title: "1 > 0",
      "data-s": "a > b",
      width: "800",
      disabled: "",
      alt: "",
    });

    assert.equal(opens[1].tag, "img");
    assert.equal(opens[1].selfClosing, true);
    assert.deepEqual(opens[1].attrs, { src: "/a.jpg", alt: "Logo" });

    assert.deepEqual(closes, ["a"]);
    assert.deepEqual(texts, ["Lien"]);
  });

  it("only extracts the requested attributes when wantedAttrs is given", () => {
    const { opens } = collectTokens(
      '<div class="grosse classe" style="color:red" id="bloc-1" data-x="123"></div>',
      { wantedAttrs: new Set(["id"]) },
    );
    assert.deepEqual(opens[0].attrs, { id: "bloc-1" });
  });

  it("cleanly handles tags cut at the end of the document", () => {
    const t1 = collectTokens('<p>OK</p><div class="coupe');
    assert.deepEqual(t1.opens.map((o) => o.tag), ["p"]);
    assert.deepEqual(t1.texts, ["OK"]);

    const t2 = collectTokens("<p>OK</p></p");
    assert.deepEqual(t2.opens.map((o) => o.tag), ["p"]);
    assert.deepEqual(t2.closes, ["p"]);

    const t3 = collectTokens("<p>Fin<");
    assert.deepEqual(t3.texts, ["Fin<"]);
  });

  it("handles raw content (script, style, textarea, title) and ignores noscript and template", () => {
    const html =
      "<title>Titre &amp; <b>brut</b></title>" +
      "<style>body > p { content: '<div>'; }</style>" +
      "<textarea name='msg'><p>exemple</p></textarea>" +
      "<noscript><img src='/pixel.gif'><p>Activez JS</p></noscript>" +
      "<template><div><template><p>imbriqué</p></template><span>caché</span></div></template>" +
      "<p>Visible</p>";

    const { opens, closes, texts, raws } = collectTokens(html);
    assert.deepEqual(opens.map((o) => o.tag), ["title", "style", "textarea", "p"]);
    assert.deepEqual(closes, ["title", "style", "textarea", "p"]);
    assert.deepEqual(texts, ["Visible"]);
    assert.deepEqual(raws, [
      { tag: "title", text: "Titre &amp; <b>brut</b>" },
      { tag: "style", text: "body > p { content: '<div>'; }" },
      { tag: "textarea", text: "<p>exemple</p>" },
    ]);
  });

  it("handles <script> containing '</', a closed '<!--', an unclosed '<!--' and HTML5 double escaping", () => {
    const html =
      '<script>const a = "</" + "script>"; const b = "</div >";</script>' +
      '<script><!-- const c = 1; // --></script>' +
      '<script><!-- const d = 2; </script>' +
      '<script><!-- const e = "<script>x</script>"; --></script>' +
      "<p>Après</p>";

    const { opens, texts, raws } = collectTokens(html);
    assert.deepEqual(opens.map((o) => o.tag), ["script", "script", "script", "script", "p"]);
    assert.deepEqual(texts, ["Après"]);
    assert.equal(raws.length, 4);
    assert.ok(raws[0].text.includes('"</"'));
    assert.ok(raws[3].text.includes('"<script>x</script>"'));
  });

  it("keeps lone '<' characters in text", () => {
    const { opens, texts } = collectTokens("<p>2 < 3 et 5 > 4, a<3, <<<</p>");
    assert.deepEqual(opens.map((o) => o.tag), ["p"]);
    assert.deepEqual(texts, ["2 < 3 et 5 > 4, a<3, <<<"]);
  });

  it("decodes named, decimal and hexadecimal HTML entities", () => {
    assert.equal(
      decodeHtmlEntities("Boulangerie &amp; P&acirc;tisserie &#39;L&#x27;&eacute;pi&#x20AC; &inconnue;"),
      "Boulangerie & Pâtisserie 'L'épi€ &inconnue;",
    );
  });

  it("stays linear on hostile 1 MB pages", () => {
    const ONE_MB = 1024 * 1024;
    const cases = [
      ["'<' répété 1 Mo", "<".repeat(ONE_MB)],
      ["'<a ' sans '>' 1 Mo", "<a ".repeat(350000)],
      ["commentaire non fermé 1 Mo", "<!--" + "x".repeat(ONE_MB)],
      ["attributs sans fin 1 Mo (fermé)", "<div " + 'a="1" '.repeat(170000) + ">"],
      ["attributs sans fin 1 Mo (non fermé)", "<div " + "a=1 ".repeat(260000)],
      ["100 000 balises imbriquées", "<div>".repeat(100000)],
      ["guillemet jamais fermé 1 Mo", '<div title="' + "a".repeat(ONE_MB)],
      ["<script> avec '<!--' répété 1 Mo", "<script>" + "<!--".repeat(260000)],
    ];

    for (const [label, payload] of cases) {
      const start = performance.now();
      let count = 0;
      parseHtml(payload, {
        onOpenTag(_tag, attrs) {
          count += 1;
          attrs.get("id");
        },
        onCloseTag() {},
        onText() {},
        onRawText() {},
      });
      const elapsed = performance.now() - start;
      assert.ok(
        elapsed < 500,
        `${label} a pris ${elapsed.toFixed(1)} ms (attendu < 500 ms, balises=${count})`,
      );
    }
  });
});
