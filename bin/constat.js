#!/usr/bin/env node
import { run } from "../lib/cli/run.js";

// exitCode plutôt que exit() : la sortie a le temps de partir en entier dans un tube.
process.exitCode = await run(process.argv.slice(2));
