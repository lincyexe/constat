#!/usr/bin/env node
import { run } from "../lib/cli/run.js";

// exitCode rather than exit(): piped output gets the time to flush completely.
process.exitCode = await run(process.argv.slice(2));
