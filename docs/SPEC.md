# Specification

Constat analyzes the home page of a website and returns a report written for its owner, not for a developer. No runtime dependency.

## 1. Structure

| Path | Role |
|---|---|
| `lib/guard.js` | Validates an address. Pure functions. |
| `lib/net.js` | Controlled requests: guard, budget, timeouts, redirects. |
| `lib/html.js` | HTML tag reader, in one pass. Pure. |
| `lib/patterns.js`, `lib/phone.js` | Trackers, consent tools, anti-bot pages, legal and contact links, phone numbers. |
| `lib/page.js` | Turns HTML into facts. Pure. |
| `lib/collect.js` | Chains the steps and returns the **facts** (`Facts`). No judgment. |
| `lib/rules/*.js` | Turn facts into results. Pure functions, tested directly in Node. |
| `lib/i18n/*.js` | All the texts, in English and French. |
| `lib/report.js` | `buildReport(facts, options)`: applies the rules, computes the score, sorts. Pure. |
| `lib/audit.js` | `audit(url, options)`: collects, then builds the report. |
| `lib/cli/`, `bin/` | Command line and its output formats. |
| `lib/html-report.js` | Standalone HTML report. |
| `action.yml`, `action/` | GitHub Action. |
| `functions/api/audit.js` | HTTP route of the website: limit, cache, errors. |
| `web/` | Website (HTML, CSS, JavaScript modules). |

Facts and judgments are kept apart: the collector measures, the rules judge. "I don't know" is a valid answer everywhere.

## 2. Web API

`GET /api/audit?url=<address>&lang=<fr|en>` returns JSON with `Cache-Control: no-store`. `lang` defaults to `fr`. It only serves the Constat website: use the command line or the library for your own projects.

- 200 `{ "ok": true, "report": Report }`
- otherwise `{ "ok": false, "error": { "code", "message" } }`, with a message that can be shown as is.

| Code | HTTP | When |
|---|---|---|
| `INVALID_URL` | 400 | the address or the language can't be read |
| `BLOCKED_HOST` | 400 | private address, IP address, forbidden port |
| `FORBIDDEN` | 403 | call coming from another website (`Sec-Fetch-Site`) |
| `RATE_LIMITED` | 429 | more than 10 analyses in 10 minutes per IP (`Retry-After`) |
| `UNREACHABLE` | 502 | DNS, connection or certificate failure |
| `TIMEOUT` | 504 | no answer in time |
| `REFUSED` | 502 | 401, 403, 429, 503 or an anti-bot page: that page is **never** scored |
| `HTTP_ERROR` | 502 | any other 4xx or 5xx |
| `NOT_HTML` | 422 | the response isn't HTML |
| `TOO_MANY_REDIRECTS` | 502 | more than 5 |

## 3. Safeguards of the collector

- `http:` and `https:` only, ports 80 and 443, no credentials in the address. Without a protocol, `https://` is tried first, then `http://` if the connection fails. The web API ignores the `?…` part of the address typed by the visitor.
- Refused: any IP address (v4, v6, and their decimal, hexadecimal and octal forms), names without a dot, `localhost`, `.local`, `.internal`, `.lan`, `.home`, `.corp`, `.test`, `.invalid`, `.example`, `.onion`, `.arpa`, and Constat's own website.
- **Redirects are followed by hand**, and every hop goes through the guard again. So do resources, `robots.txt` and the sitemap. A `Sitemap` declared in `robots.txt` is only followed on the same host, a subdomain or the parent domain of the website.
- Page: 8 s and 1 MB of HTML at most (beyond that it is cut and `html.truncated = true`). Resource: a one-byte `GET` (`Range`), whose response announces the total size, 4 s. At most 12 weighing requests per foreign host. Whole analysis: 20 s.
- Limits of Cloudflare's free plan: 50 subrequests, 6 connections at a time, 10 ms of CPU. Hence 25 resources at most, 5 at a time, **40 subrequests in total**, and a hand-written HTML reader. `HTMLRewriter` was tried: about 25 µs per tag because of the round trips to JavaScript, which means 40 ms for a normal page.
- User agent: `Constat/1.0 (+https://github.com/lincyexe/constat)`.
- The HTML of the website is never returned nor kept. Only short texts (300 characters at most) come out.
- Reports are cached for 10 minutes per address and language. The limit per visitor uses the same cache, so it is approximate (one count per data center), and its key holds a SHA-256 of the IP address (`/64` prefix in IPv6), never the address itself.
- `collect(input, { allowLocal })` lifts the address restrictions for the command line only, and only if the requested address is itself local. It is never available from `functions/`.
- `viaCloudflare` (used by `functions/`) makes `compression` unknown for websites behind Cloudflare, because pages travel uncompressed between two Cloudflare servers.

## 4. `Facts`

`null` means "impossible to know". An unknown is never replaced by 0 or `false`.

```js
{
  requestedUrl, finalUrl, fetchedAt,            // ISO 8601
  status, redirects: [url], responseMs,         // until the headers arrive
  httpRedirectsToHttps: true|false|null,        // tests http://<host>/
  headers: { hsts, nosniff, frameProtection, compression }, // booleans or null
  html: {
    bytes, truncated, lang, title, titleCount, description, viewport,
    canonical, robotsMeta, h1: [text], headingLevels: [1,2,2,3],
    og: { title, description, image }, favicon,
    textLength,                                  // visible text, without scripts and styles
    images: { total, missingAlt, withoutDimensions },
    links: { total, withoutName }, buttons: { total, withoutName },
    fields: { total, withoutLabel },
    mixedContent,                                // http:// resources in an https:// page
    legalLink, privacyLink, contactLink,         // { text, href } or null
    phone, email, form,                          // booleans
    trackers: [name], consentTool: name|null,
    generator, jsRendered                        // almost empty page filled in by JavaScript
  },
  resources: { found, measured, totalBytes, items: [{ url, type, bytes|null }] }, // type: image|script|style
  robotsTxt: true|false|null, robotsBlocksAll: true|false|null, sitemap: true|false|null
}
```

## 5. Rules

A rule is `{ id, category, weight (1 to 3), evaluate(facts) }` and returns `{ status, detail: { key, params }, evidence? }`.
`status` is `ok`, `improve`, `problem` or `unknown`. `detail` points to a text in `lib/i18n/`. `evidence` holds 5 short texts at most.
If `html.jsRendered`, every rule that depends on visible content returns `unknown` instead of a false problem.

| Category | id (weight) |
|---|---|
| `security` | `https`(3) `https-redirect`(2) `mixed-content`(2) `hsts`(1) `nosniff`(1) `frame-protection`(1) |
| `mobile` | `viewport`(3) `page-weight`(2) `heavy-images`(2) `response-time`(2) `compression`(1) `image-dimensions`(1) |
| `search` | `indexable`(3) `title`(3) `description`(2) `h1`(1) `social-preview`(1) `sitemap`(1) |
| `accessibility` | `lang`(1) `image-alt`(2) `headings`(1) `link-names`(2) `field-labels`(2) |
| `trust` | `legal`(3) `contact`(2) `privacy`(2) `trackers`(2) `favicon`(1) |

Thresholds:

- Total weight: good up to 1.5 MB, to improve up to 4 MB, a problem beyond.
- Images: heavy from 500 KB, a problem from 1 MB.
- Response time: good up to 800 ms, to improve up to 1,800 ms, a problem beyond.
- Title: 15 to 65 characters. Description: 70 to 170.
- `trackers`: a tracker without a consent tool is `improve`, never `problem`, because we can't see what happens after a click.
- `legal`, `privacy`, `contact`: we look for a **link** (or a phone number, an email address or a form for `contact`). Missing means "we didn't find it", never "you are breaking the law".
- `legal`: a missing page is a `problem` for French, German and Austrian websites (page language `fr` or `de`, or a `.fr`, `.de` or `.at` domain), and `improve` elsewhere.

The judgment never depends on the language of the report.

## 6. `Report`

```js
{
  version: 1, lang, url, host, analyzedAt, demo: false,
  score,                    // 0 to 100, or null if less than half of the weight can be verified
  verdict,                  // one sentence
  capped: null | { max, reason },
  counts: { ok, improve, problem, unknown },
  categories: [{ id, label, score|null, counts }],
  findings: [{ id, category, weight, status, title, detail, evidence, why, fix, effort, who }],
  facts: { responseMs, totalBytes, measured, found, redirects, generator, jsRendered, truncated }
}
```

- Points: ok = 1, improve = 0.5, problem = 0, `unknown` isn't counted. Score = 100 × Σ(points × weight) / Σ(weight), rounded.
- Caps: no HTTPS, 40 at most. Hidden from search engines, 60 at most.
- Order: `problem`, `improve`, `unknown`, `ok`, then decreasing weight.
- `effort`: `quick` (under an hour), `medium` (half a day), `long`. `who`: `owner` or `developer`.
- `fix` may contain code between backticks.

## 7. Command line

Node 22 or later, no dependency. Options are listed in the [README](../README.md#all-options) and by `--help`.

- Exit codes: `0` fine, `1` threshold not met, `2` wrong usage, `3` the website couldn't be analyzed.
- The report goes to stdout and messages go to stderr. Colors only appear in a terminal, and `NO_COLOR` is respected.
- A `null` score with `--min-score` exits with code 3 and an explanation, never with a silent success.
- Text from the website is stripped of control characters (no terminal injection) and escaped in Markdown.
- `--format prompt` presents text from the website as data, inside a fenced block that it can't close.

## 8. Standalone HTML report

- One file, about 150 KB: styles and fonts are embedded, and it makes **no network request**.
- Drawn by the views of the website (`web/js/report.js` and its neighbors), rendered in Node through a tiny replacement document. There is no second design to maintain.
- Works without JavaScript. One optional script opens closed findings when printing. The page carries a strict Content Security Policy with the exact hashes of the script and the styles.
- `noindex`: a client's report has no business in search results.

## 9. GitHub Action

- Runs on Node 24 straight from the repository, without a build step.
- Writes the report to the job summary, one annotation per problem, and the `score`, `problems` and `report` outputs.
- Without a threshold, it only fails if the analysis is impossible.
- GitHub workflow commands are suspended while text from the website is printed.
