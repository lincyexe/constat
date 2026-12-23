// Conseils en anglais américain naturel pour propriétaires de petits sites et développeurs indépendants.
// Titres <= 60 caractères, termes techniques expliqués entre parenthèses, actions concrètes avec extraits.

export const EN_ADVICE = {
  // --- Security ---

  https: {
    titles: {
      ok: "Your site uses a secure HTTPS connection",
      improve: "Your HTTPS connection needs a quick check",
      problem: "Your site does not use HTTPS",
      unknown: "Could not check whether the site uses HTTPS",
    },
    why: "Without HTTPS (an encrypted connection shown as a padlock in the address bar), browsers display a 'Not Secure' warning that makes visitors hesitate before trusting your site.",
    fix: "Enable a free TLS certificate (the file that turns on HTTPS, such as Let's Encrypt) in your hosting or CDN dashboard, and make sure automatic renewal is on.",
    effort: "rapide",
    who: "prestataire",
  },

  "https-redirect": {
    titles: {
      ok: "HTTP visits automatically redirect to HTTPS",
      improve: "The redirect to HTTPS needs a quick check",
      problem: "The insecure HTTP address stays open",
      unknown: "Could not check the HTTP-to-HTTPS redirect",
    },
    why: "When someone types your domain name or follows an old http:// link (an unencrypted address), they can land on the unprotected version and see a browser warning.",
    fix: "Turn on automatic HTTPS redirection at your host, or add a 301 redirect (permanent redirect) on port 80, for example in Nginx: `return 301 https://$host$request_uri;`.",
    effort: "rapide",
    who: "prestataire",
  },

  "mixed-content": {
    titles: {
      ok: "All loaded files use secure HTTPS links",
      improve: "Some loaded files need a security check",
      problem: "Insecure files break the HTTPS padlock",
      unknown: "Could not check for mixed content",
    },
    why: "Even when your page uses HTTPS (an encrypted connection), a single image, font, or script loaded over plain http:// can trigger a browser warning or get blocked.",
    fix: "Update every http:// asset URL in your HTML and CSS to https://, or serve the `Content-Security-Policy: upgrade-insecure-requests` HTTP header (a server rule telling browsers to switch http:// links to https://).",
    effort: "rapide",
    who: "prestataire",
  },

  hsts: {
    titles: {
      ok: "Browsers are told to stick to HTTPS",
      improve: "Browsers are not told to stick to HTTPS",
      problem: "The HSTS security header is misconfigured",
      unknown: "Could not check the HSTS security header",
    },
    why: "Without HSTS (Strict-Transport-Security, a rule that tells browsers to always use HTTPS), the first visit on a public Wi-Fi network can briefly go over unencrypted HTTP before redirecting.",
    fix: "Once HTTPS works across your whole site, add the HTTP response header `Strict-Transport-Security: max-age=31536000; includeSubDomains` (tells browsers to remember HTTPS for one year).",
    effort: "rapide",
    who: "prestataire",
  },

  nosniff: {
    titles: {
      ok: "Browsers respect declared file types",
      improve: "File-type sniffing protection is missing",
      problem: "File-type sniffing protection is misconfigured",
      unknown: "Could not check the X-Content-Type-Options header",
    },
    why: "Without this guard, a browser might guess a file's type on its own and treat an uploaded image or text file as runnable code.",
    fix: "Add the HTTP response header `X-Content-Type-Options: nosniff` (stops browsers from guessing file types) in your server, CDN, or hosting headers configuration.",
    effort: "rapide",
    who: "prestataire",
  },

  "frame-protection": {
    titles: {
      ok: "Other sites cannot embed your page in a frame",
      improve: "Other sites can embed your page in a frame",
      problem: "Frame embedding protection is missing",
      unknown: "Could not check frame embedding protection",
    },
    why: "Without frame protection, a malicious site can load your page inside a hidden iframe (an embedded window) to trick visitors into clicking buttons they cannot see.",
    fix: "Send the HTTP response header `Content-Security-Policy: frame-ancestors 'self'` (or `X-Frame-Options: SAMEORIGIN`) so only your own site can embed your pages.",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Mobile & Speed ---

  viewport: {
    titles: {
      ok: "The page adapts well to phone screens",
      improve: "Mobile viewport settings need a tweak",
      problem: "The page is not set up for phone screens",
      unknown: "Could not check mobile viewport settings",
    },
    why: "Many visitors open your site on a phone while on the go. Without a viewport setting (a tag that matches the page width to the phone screen), the page shrinks down and forces constant pinching and zooming.",
    fix: "Add `<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">` inside `<head>`, and avoid `user-scalable=no` or `maximum-scale=1` so visitors can still zoom in.",
    effort: "rapide",
    who: "prestataire",
  },

  "page-weight": {
    titles: {
      ok: "The home page stays light and quick to load",
      improve: "The home page is a bit heavy to download",
      problem: "The home page is very heavy to download",
      unknown: "Could not measure the home page weight",
    },
    why: "A heavier page takes longer to open on mobile data or slower connections, which can make impatient visitors leave before seeing your content.",
    fix: "Aim to keep the home page under 1.5 MB: compress the largest images, remove unused scripts (JavaScript code files), and add `loading=\"lazy\"` to images below the first screen.",
    effort: "moyen",
    who: "prestataire",
  },

  "heavy-images": {
    titles: {
      ok: "Your images are reasonably sized",
      improve: "A few images are on the heavy side",
      problem: "Oversized images slow down the home page",
      unknown: "Could not measure image file sizes",
    },
    why: "Photos uploaded straight from a phone or camera often weigh several megabytes each and keep visitors waiting before the page finishes appearing.",
    fix: "Resize photos to about 1,600 px wide, aim for under 300 KB, and export them as WebP or AVIF (modern, smaller image formats). Add `loading=\"lazy\"` on images further down the page.",
    effort: "rapide",
    who: "vous",
  },

  "response-time": {
    titles: {
      ok: "The server responds quickly",
      improve: "The server takes a bit long to respond",
      problem: "The server responds slowly",
      unknown: "Could not measure server response time",
    },
    why: "Before a browser can even start drawing your page, it waits for the first byte from your server. A slow response can make the site feel broken.",
    fix: "Enable page caching (storing a ready-to-send copy of the page), turn off unused plugins, or put a CDN (a network that serves cached copies closer to visitors) in front of your server so responses stay under 800 ms.",
    effort: "moyen",
    who: "prestataire",
  },

  compression: {
    titles: {
      ok: "The page is compressed before being sent",
      improve: "Server compression is not enabled",
      problem: "Server compression is misconfigured",
      unknown: "Could not check server compression",
    },
    why: "Compressing HTML, CSS, and JavaScript (like zipping files before sending) cuts download size and makes the page open faster on phones.",
    fix: "Enable Brotli or gzip (automatic HTTP text compression) in your server or CDN settings, for example `gzip on;` in Nginx, so responses include a `Content-Encoding` header.",
    effort: "rapide",
    who: "prestataire",
  },

  "image-dimensions": {
    titles: {
      ok: "Images reserve their space while loading",
      improve: "Images may make the page jump while loading",
      problem: "Images are missing width and height sizes",
      unknown: "Could not check image dimensions",
    },
    why: "When an image's width and height are missing, text and buttons can shift around as photos load, making visitors tap the wrong thing on a phone.",
    fix: "Add width and height attributes to every `<img>` tag, such as `<img src=\"hero.webp\" alt=\"...\" width=\"1200\" height=\"800\">`, and keep CSS `max-width: 100%; height: auto;` so it still scales on small screens.",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Search Visibility ---

  indexable: {
    titles: {
      ok: "Search engines are allowed to list your site",
      improve: "Search engine access looks uncertain",
      problem: "Your site asks search engines not to list it",
      unknown: "Could not check search engine access",
    },
    why: "A forgotten block left over from a staging site can keep your pages out of search results, even when someone searches for your exact name.",
    fix: "Remove `<meta name=\"robots\" content=\"noindex\">` (the tag that hides a page from search engines) or the `X-Robots-Tag: noindex` header, and make sure `/robots.txt` (the file with crawler rules) does not contain `Disallow: /` for `User-agent: *`.",
    effort: "rapide",
    who: "prestataire",
  },

  title: {
    titles: {
      ok: "Your page title is a good length for search",
      improve: "Your page title could be tightened up",
      problem: "Your home page is missing a title tag",
      unknown: "Could not check the page title",
    },
    why: "The page title is the headline shown in search results and browser tabs. A clear title with your name and what you offer helps people know they are in the right place.",
    fix: "Place one clear `<title>` tag of 15 to 65 characters inside `<head>`, for example: `<title>Oak Bakery: Sourdough Bread & Pastries in Austin</title>`.",
    effort: "rapide",
    who: "vous",
  },

  description: {
    titles: {
      ok: "Your search description is a good length",
      improve: "Your search description needs a small tweak",
      problem: "Your home page has no search description",
      unknown: "Could not check the search description",
    },
    why: "Search engines often show those one or two lines under your title to explain what you do, where you are, or why someone should click.",
    fix: "Add a plain 70-to-170-character summary inside `<head>` using `<meta name=\"description\" content=\"Fresh sourdough bread, croissants, and coffee baked daily in downtown Austin.\">`.",
    effort: "rapide",
    who: "vous",
  },

  h1: {
    titles: {
      ok: "The home page has one clear main heading",
      improve: "The home page has multiple main headings",
      problem: "The home page is missing a main heading",
      unknown: "Could not check the main heading",
    },
    why: "One clear main heading at the top of the page helps both visitors and search engines understand what your site is about at a glance.",
    fix: "Use a single `<h1>Your Main Headline</h1>` for the main title on the home page, and use `<h2>` or `<h3>` (subheadings) for the sections below it.",
    effort: "rapide",
    who: "vous",
  },

  "social-preview": {
    titles: {
      ok: "Link sharing previews are all set",
      improve: "Link sharing previews are incomplete",
      problem: "No link sharing preview is set up",
      unknown: "Could not check link sharing previews",
    },
    why: "When someone shares your link in a text message, Slack, or social app, a preview card with a title, short summary, and image makes the link look clean and inviting.",
    fix: "Add Open Graph tags (metadata read by chat and social apps) inside `<head>`: `<meta property=\"og:title\" content=\"...\">`, `<meta property=\"og:description\" content=\"...\">`, and `<meta property=\"og:image\" content=\"https://yoursite.com/share.jpg\">`.",
    effort: "rapide",
    who: "vous",
  },

  sitemap: {
    titles: {
      ok: "A sitemap is available for search engines",
      improve: "No sitemap was found for search engines",
      problem: "The sitemap could not be reached",
      unknown: "Could not check the sitemap",
    },
    why: "A sitemap (an XML list of your site's URLs) helps search engines discover your important pages and notice updates sooner.",
    fix: "Generate a `/sitemap.xml` file in your CMS or build tool and declare it in `/robots.txt` by adding: `Sitemap: https://yoursite.com/sitemap.xml`.",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Accessibility ---

  lang: {
    titles: {
      ok: "The page language is clearly declared",
      improve: "The page language code looks unusual",
      problem: "The page language is not declared",
      unknown: "Could not check the page language",
    },
    why: "Declaring the page language lets screen readers (software that reads pages aloud for blind or low-vision visitors) use the right pronunciation and keeps browsers from offering unnecessary translations.",
    fix: "Add a standard language code (BCP 47 format, like `en` or `en-US`) to your opening HTML tag: `<html lang=\"en\">`.",
    effort: "rapide",
    who: "prestataire",
  },

  "image-alt": {
    titles: {
      ok: "Every image has descriptive alt text",
      improve: "A few images are missing alt text",
      problem: "Several images are missing alt text",
      unknown: "Could not check image alt text",
    },
    why: "Alt text (a short hidden description) is read aloud by screen readers, appears if an image fails to load, and helps search engines understand what the photo shows.",
    fix: "Add a concise alt attribute to every meaningful image, like `<img src=\"loaf.jpg\" alt=\"Fresh country sourdough loaf\">`, and use an empty `alt=\"\"` only for purely decorative graphics.",
    effort: "rapide",
    who: "vous",
  },

  headings: {
    titles: {
      ok: "Page headings follow a logical order",
      improve: "Page headings skip one or more levels",
      problem: "No headings structure the home page",
      unknown: "Could not check the heading structure",
    },
    why: "Ordered headings work like an outline, making the page easier to scan for everyone and helping keyboard and screen-reader users jump straight to the right section.",
    fix: "Nest headings in order without skipping levels (`<h1>`, then `<h2>`, then `<h3>`), and use CSS `font-size` instead of picking a heading tag just for its visual size.",
    effort: "rapide",
    who: "vous",
  },

  "link-names": {
    titles: {
      ok: "Links and buttons have clear accessible names",
      improve: "A few links or buttons have no readable name",
      problem: "Several links or buttons have no readable name",
      unknown: "Could not check link and button names",
    },
    why: "An icon-only button or link (like a menu icon or social logo) with no text label is announced as empty by screen readers, leaving visitors guessing what it does.",
    fix: "Add visible text or an `aria-label` attribute (a text name read aloud by assistive tools) to icon-only controls, for example: `<button aria-label=\"Open menu\">...</button>`.",
    effort: "rapide",
    who: "prestataire",
  },

  "field-labels": {
    titles: {
      ok: "Form fields have clear labels",
      improve: "A form field is missing a proper label",
      problem: "Form fields are missing proper labels",
      unknown: "Could not check form field labels",
    },
    why: "Properly linked labels (such as Name, Email, or Message) stay visible while typing and tell screen readers and mobile browsers what each input expects.",
    fix: "Connect a visible `<label>` to every input (do not rely on placeholder text alone), for example: `<label for=\"email\">Email</label><input id=\"email\" type=\"email\">`.",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Trust ---

  legal: {
    titles: {
      ok: "A legal or terms link was found on the page",
      improve: "No legal or terms link found on the home page",
      problem: "No legal notice link found on the home page",
      unknown: "Could not check for a legal notice link",
    },
    why: "Visitors want to know who runs a website before reaching out or buying. Putting a clear legal notice, imprint, or terms link in the footer builds immediate trust.",
    fix: "Create a Terms or Legal Notice page (owner details, address, and contact info; called Impressum in Germany/Austria or Mentions légales in France) and link to it in the footer: `<a href=\"/terms\">Terms</a>` or `<a href=\"/legal\">Legal Notice</a>`.",
    effort: "rapide",
    who: "vous",
  },

  contact: {
    titles: {
      ok: "Contact details are easy to find",
      improve: "Contact details could be easier to reach",
      problem: "No contact option found on the home page",
      unknown: "Could not check for contact details",
    },
    why: "When someone wants to ask a question, book, or report an issue, finding a phone number, email, or contact page in seconds makes your site feel real and dependable.",
    fix: "Add a visible contact link, clickable phone number, or email in your header or footer, for example: `<a href=\"/contact\">Contact us</a>` or `<a href=\"tel:+15551234567\">+1 555-123-4567</a>`.",
    effort: "rapide",
    who: "vous",
  },

  privacy: {
    titles: {
      ok: "A privacy policy link was found on the page",
      improve: "The privacy policy link is hard to spot",
      problem: "No privacy policy link found on the home page",
      unknown: "Could not check for a privacy policy link",
    },
    why: "People like to know what happens to their email address, phone number, or cookies (small files stored by the browser) when they visit your site or fill out a form.",
    fix: "Publish a plain-language Privacy Policy page explaining what data you collect, why, and how to request deletion, then link to it in your footer: `<a href=\"/privacy\">Privacy Policy</a>`.",
    effort: "moyen",
    who: "vous",
  },

  trackers: {
    titles: {
      ok: "No trackers detected without a consent banner",
      improve: "Tracking scripts found without a consent tool",
      problem: "Tracking scripts found without a consent tool",
      unknown: "Could not check for tracking scripts",
    },
    why: "Many visitors expect a clear choice before analytics or ad trackers run. Since our check does not click banners, we only flag that a tracker was found with no recognized consent tool in the HTML.",
    fix: "First, remove any analytics or ad script you do not actually use. If you keep them, add a consent banner (a tool that lets visitors accept or decline trackers before they load) or switch to a cookie-free analytics option.",
    effort: "moyen",
    who: "prestataire",
  },

  favicon: {
    titles: {
      ok: "Your site shows a tab icon (favicon)",
      improve: "No tab icon (favicon) was found",
      problem: "No tab icon (favicon) is declared",
      unknown: "Could not check for a tab icon (favicon)",
    },
    why: "That small icon in browser tabs and bookmarks gives your site a polished look and helps visitors spot it when they have several tabs open.",
    fix: "Add a square icon file (PNG or SVG) to your site and link it inside `<head>`: `<link rel=\"icon\" href=\"/favicon.svg\" type=\"image/svg+xml\">`.",
    effort: "rapide",
    who: "vous",
  },
};
