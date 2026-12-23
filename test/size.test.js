import test from "node:test";
import assert from "node:assert/strict";
import { readTotalSize } from "../lib/collect.js";

const size = (status, headers) => readTotalSize(status, new Headers(headers));

test("Taille d'un fichier : réponse partielle", () => {
  assert.equal(size(206, { "content-range": "bytes 0-0/38834", "content-length": "1" }), 38834);
  assert.equal(size(206, { "content-range": "bytes 0-0/*" }), null);
  assert.equal(size(206, { "content-length": "1" }), null);
});

test("Taille d'un fichier : serveur qui ignore la demande partielle", () => {
  assert.equal(size(200, { "content-length": "245154" }), 245154);
  assert.equal(size(200, {}), null);
  assert.equal(size(200, { "content-length": "900", "content-encoding": "br" }), null);
  assert.equal(size(404, { "content-length": "900" }), null);
});
