<p align="center">
  <img src="web/favicon.svg" width="72" height="72" alt="">
</p>

<h1 align="center">Constat</h1>

<p align="center"><b>A website check-up you can actually hand to a client.</b></p>

<p align="center">
  28 checks, explained in plain English. A score, the 3 things to fix first, and a report anyone can read.<br>
  Zero dependencies. No browser to install. Done in seconds.
</p>

<pre align="center">npx github:lincyexe/constat <b>example.com</b></pre>

<p align="center">
  <a href="https://github.com/lincyexe/constat/actions/workflows/tests.yml"><img src="https://github.com/lincyexe/constat/actions/workflows/tests.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/dependencies-0-1d4f9c" alt="0 dependencies">
  <img src="https://img.shields.io/badge/node-%E2%89%A5%2022-1d4f9c" alt="Node 22 or later">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1d4f9c" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://constat-web.pages.dev/en/"><b>Try it in your browser</b></a> ·
  <a href="https://constat-web.pages.dev/en/?example">See a sample report</a> ·
  <a href="#in-your-ci">GitHub Action</a> ·
  <a href="README.fr.md">Français</a>
</p>

<p align="center">
  <a href="https://constat-web.pages.dev/en/?example"><img src="docs/images/report.png" width="820" alt="A Constat report for a fictional bakery: 70 out of 100, the three things to fix first, and a sketch of the page showing where each problem is."></a>
</p>

## Why another audit tool?

Most audit tools are built for the person who already knows what a render-blocking resource is. They hand you 200 warnings and a wall of jargon.

Constat is built for the conversation that comes after: *“So, what's wrong with my site?”*

- **Three things first.** Every report opens with the three fixes that matter most.
- **Plain language.** Each point says what was measured, why it matters, how to fix it, how long it takes, and who can do it.
- **Honest.** When Constat can't verify something, it says so and leaves it out of the score. It never guesses.
- **Light.** It reads the page the way the server sends it. Nothing to install but Node, no headless browser, no account, no API key.

*Constat* is the French word for an official statement of facts, like the form two drivers fill in after a fender bender.

## Usage

```bash
npx github:lincyexe/constat example.com
```

<p align="center"><img src="docs/images/terminal.gif" width="820" alt="Constat running in a terminal: the score, the three things to fix first, then the other findings."></p>

### A report for your client

```bash
npx github:lincyexe/constat example.com --format html --output report.html --author "Jane Doe, web designer"
```

One self-contained HTML file (about 150 KB): fonts and styles included, no tracking, no external request. Email it, host it, or print it to PDF.

### A to-do list for your coding agent

```bash
npx github:lincyexe/constat localhost:3000 --allow-local --format prompt
```

Prints a brief you can paste into Claude Code, Cursor, Codex or any other agent: what to fix, in what order, and how to check that each fix worked. There is also a ready-made [agent skill](skills/constat/SKILL.md):

```bash
npx skills add lincyexe/constat
```

### All options

| Option | What it does |
|---|---|
| `--lang en\|fr` | Language of the report (default: `en`) |
| `--format text\|html\|markdown\|json\|prompt` | Output format (default: `text`) |
| `--output <file>` | Write the report to a file |
| `--author <name>` | “Prepared by …” in the HTML report |
| `--badge <file.svg>` | Write a score badge for your README |
| `--min-score <0-100>` | Exit with code 1 below this score |
| `--fail-on <ids>` | Exit with code 1 if one of these checks finds a problem |
| `--ignore <ids>` | Leave these checks out of the report and the score |
| `--allow-local` | Allow `localhost` and private addresses |
| `--verbose` | Also show what's good, and all the advice |

Exit codes: `0` fine, `1` threshold not met, `2` wrong usage, `3` the site couldn't be analyzed.

## In your CI

```yaml
- uses: lincyexe/constat@v1
  with:
    url: https://example.com
    min-score: 80
```

The report appears in the job summary and each problem becomes an annotation. No threshold? Then it only reports and never breaks your build.

<details>
<summary><b>Check a pull request before it ships</b></summary>

```yaml
name: Constat
on: pull_request

permissions:
  contents: read

jobs:
  constat:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: npm ci && npm run build
      - name: Serve the site and wait until it answers
        run: |
          npx --yes serve dist --listen 3000 &
          timeout 60 sh -c 'until curl -sf http://localhost:3000/ > /dev/null; do sleep 0.5; done'
      - uses: lincyexe/constat@v1
        with:
          url: http://localhost:3000
          allow-local: true
          fail-on: title,viewport,image-alt
          ignore: https,https-redirect,hsts
```

</details>

## In your code

```bash
npm install github:lincyexe/constat
```

```js
import { audit } from 'constat';

const report = await audit('https://example.com', { lang: 'en' });

console.log(report.score, report.verdict);
```

## What it checks

| Theme | Checks |
|---|---|
| **Security** | HTTPS, redirect to HTTPS, mixed content, HSTS, content sniffing, framing |
| **Mobile & speed** | Viewport, page weight, heavy images, compression, response time, image dimensions |
| **Search visibility** | Indexing allowed, title, description, main heading, sitemap, social preview |
| **Accessibility** | Page language, image descriptions, form labels, link names, heading order |
| **Trust** | Contact details, legal page, privacy page, trackers, site icon |

Links and phone numbers are recognized on English, French, German, Spanish, Italian, Portuguese and Dutch sites. Every check, its weight and its thresholds are listed in the [specification](docs/SPEC.md).

## What it doesn't do

- **It reads one page and doesn't run JavaScript.** If a page is built entirely in the browser, Constat tells you it can't score it rather than giving a misleading number.
- **It doesn't measure Core Web Vitals.** [Lighthouse](https://github.com/GoogleChrome/lighthouse) does, and goes much deeper on performance. To run Lighthouse on a whole site, use [Unlighthouse](https://github.com/harlan-zw/unlighthouse).
- **It isn't a full accessibility audit.** Automated tools miss a lot. [Pa11y](https://github.com/pa11y/pa11y) and [axe](https://github.com/dequelabs/axe-core) cover far more rules, and nothing replaces a human tester.
- **It isn't legal advice.** It tells you whether it found a privacy page, not whether that page is compliant.

## Contributing

Found a wrong finding? That's the most useful thing you can report: [open an issue](https://github.com/lincyexe/constat/issues/new/choose) with the address. Adding a language is a great first contribution, and [CONTRIBUTING.md](CONTRIBUTING.md) walks you through it.

If Constat saved you some time, a ⭐ helps other people find it.

## About

Made by [Lincy](https://lincy-portfolio.pages.dev), a first-year computer science student in France, by directing AI agents (Claude and Gemini) that wrote and reviewed most of the code. Design decisions and the full specification are in [`docs/`](docs/SPEC.md).

[MIT](LICENSE)
