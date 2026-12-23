// Proves that a reader stays linear without depending on the speed of the machine:
// a content is compared with one four times larger. Linear: about 4 times longer.
// Quadratic: 16 times. The limit is 10, keeping the best of several tries.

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
  bestTime(work, small); // the first pass pays for the JavaScript engine warming up
  const smallTime = bestTime(work, small);
  const largeTime = bestTime(work, large);
  assert.ok(
    largeTime < smallTime * 10 + 5,
    `${label}: ${smallTime.toFixed(1)} ms, then ${largeTime.toFixed(1)} ms for four times more`,
  );
}
