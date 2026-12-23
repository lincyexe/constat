// Un petit site servi sur 127.0.0.1, bon ou mauvais selon le chemin, pour tester de bout en bout.

import http from "node:http";

const GOOD = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Harbor Bakery: bread and cakes in Portland</title>
  <meta name="description" content="Fresh bread, cakes and coffee baked every morning in Portland. Open Tuesday to Sunday from 7 a.m. to 6 p.m.">
  <meta property="og:title" content="Harbor Bakery">
  <meta property="og:image" content="/shop.png">
  <link rel="icon" href="/favicon.svg">
</head>
<body>
  <h1>Harbor Bakery</h1>
  <h2>Our bread</h2>
  <p>We bake sourdough, rye and country loaves every morning, with flour milled a few miles from the shop.
  Come early for warm croissants, or order a birthday cake two days ahead by phone or by email.</p>
  <a href="/contact">Contact us</a> <a href="/terms">Terms</a> <a href="/privacy">Privacy policy</a>
</body>
</html>`;

const BAD = `<!doctype html>
<html>
<head><title>::error::x</title></head>
<body>
  <h2>Welcome to our shop, please have a look around and tell us what you think about it</h2>
  <img src="/shop.png"><a href="/x"></a>
  <p>This page has several problems on purpose, so that Constat has something to say about it.
  It still contains enough text to be judged like a normal page written by a real person.</p>
<!-- ${"padding ".repeat(4000)} -->
</body>
</html>`;

export async function startSite(port = 0) {
  const server = http.createServer((request, response) => {
    const pages = { "/": GOOD, "/bad": BAD };
    const page = pages[new URL(request.url, "http://x").pathname];
    if (page) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(page);
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { host: `127.0.0.1:${server.address().port}`, close: () => server.close() };
}
