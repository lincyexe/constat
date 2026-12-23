// Prouver qu'une lecture reste linéaire sans dépendre de la vitesse de la machine :
// on compare un contenu à un contenu quatre fois plus grand. Linéaire : environ 4 fois plus long.
// Quadratique : 16 fois. La limite est à 10, avec le meilleur de plusieurs essais.

import assert from "node:assert/strict";

const RUNS = 5;

function bestTime(work, input) {
  let best = Infinity;
  for (let run = 0; run < RUNS; run += 1) {
    const start = performance.now();
    work(input);
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

export function assertLinear(work, makeInput, size, label) {
  const small = makeInput(size);
  const large = makeInput(size * 4);
  bestTime(work, small); // le premier passage paie la mise en route du moteur JavaScript
  const smallTime = bestTime(work, small);
  const largeTime = bestTime(work, large);
  assert.ok(
    largeTime < smallTime * 10 + 5,
    `${label} : ${smallTime.toFixed(1)} ms, puis ${largeTime.toFixed(1)} ms pour quatre fois plus`,
  );
}
