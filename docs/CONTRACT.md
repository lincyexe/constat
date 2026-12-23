# Contrat technique

« Constat » analyse la page d'accueil d'un site et rend un rapport pour un commerçant, pas pour un développeur.
Tout le texte visible est en français simple, au vouvoiement. Aucune bibliothèque à l'exécution.

## 1. Découpage

| Dossier | Rôle |
|---|---|
| `lib/guard.js` | Valide une adresse. Fonctions pures. |
| `lib/net.js` | Requêtes contrôlées : garde, budget, délais, redirections. |
| `lib/html.js` | Lecteur de balises HTML, en une passe. Pur. |
| `lib/patterns.js` | Listes : traceurs, bandeaux de consentement, pages anti-robot. |
| `lib/page.js` | Transforme le HTML en faits. Pur. |
| `lib/collect.js` | Enchaîne les étapes et rend les **faits** (`Facts`). Aucun jugement. |
| `lib/rules/*.js` | Transforme les faits en résultats. Fonctions pures, testables dans Node. |
| `lib/advice.js` | Textes français de chaque règle. |
| `lib/report.js` | `buildReport(facts)` : applique les règles, calcule la note, trie. Pur. |
| `functions/api/audit.js` | Route HTTP : limite, cache, erreurs. |
| `web/` | Page statique (HTML, CSS, modules JS). |
| `web/data/exemple.json` | Rapport d'un commerce **fictif**, produit par le vrai moteur. |

## 2. API

`GET /api/audit?url=<adresse>` → JSON, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`.

- 200 `{ "ok": true, "report": Report }`
- sinon `{ "ok": false, "error": { "code", "message" } }`, message en français, montrable tel quel.

| code | HTTP | Cas |
|---|---|---|
| `INVALID_URL` | 400 | adresse illisible |
| `BLOCKED_HOST` | 400 | adresse privée, IP, port interdit |
| `FORBIDDEN` | 403 | appel venant d'un autre site (`Sec-Fetch-Site` présent et différent de `same-origin`/`none`) |
| `RATE_LIMITED` | 429 | plus de 10 analyses en 10 minutes par IP (`Retry-After`) |
| `UNREACHABLE` | 502 | DNS, connexion ou certificat en échec |
| `TIMEOUT` | 504 | pas de réponse à temps |
| `REFUSED` | 502 | 401, 403, 429, 503 ou page anti-robot : on ne note **jamais** cette page |
| `HTTP_ERROR` | 502 | autre code 4xx ou 5xx |
| `NOT_HTML` | 422 | la réponse n'est pas du HTML |
| `TOO_MANY_REDIRECTS` | 502 | plus de 5 |

## 3. Garde-fous du collecteur

- `http:` et `https:` seulement, ports 80 et 443 (ou vide), pas d'identifiants dans l'adresse. Sans protocole, essayer `https://` puis `http://` si la connexion échoue. L'API ignore la partie `?…` de l'adresse saisie (le chemin est gardé) ; les redirections conservent leurs paramètres.
- Refuser : toute IP (v4, v6, formes décimales, hexadécimales, octales), les noms sans point, `localhost`, `.local`, `.internal`, `.lan`, `.home`, `.corp`, `.test`, `.invalid`, `.example`, `.onion`, `.arpa`, et `constat-web.pages.dev` avec ses sous-domaines.
- **Redirections suivies à la main** (`redirect: "manual"`), chaque saut repasse par le garde. Les ressources et `robots.txt`/`sitemap` aussi. Un `Sitemap` déclaré dans `robots.txt` n'est suivi que sur le même hôte, un sous-domaine ou le domaine parent du site analysé (sinon repli sur `/sitemap.xml`).
- Page : 8 s, 1 Mo de HTML au maximum (au-delà : on coupe et `html.truncated = true`). Ressource : `GET` d'un seul octet (`Range`), qui annonce la taille totale, 4 s. Au plus 12 requêtes de pesée par hôte étranger au site (sous-domaines du site exclus, redirections comprises) ; au-delà, on passe aux ressources d'autres hôtes dans la limite de 25 ressources. Analyse entière : 20 s.
- Offre gratuite Cloudflare : 50 sous-requêtes (cache compris), 6 connexions à la fois, 10 ms de calcul. Donc 25 ressources au maximum, 5 à la fois, **40 sous-requêtes au total**, HTML lu par `lib/html.js`, un lecteur de balises écrit à la main. `HTMLRewriter` a été essayé : environ 25 µs par balise à cause des allers-retours vers JavaScript, soit 40 ms pour une page normale.
- Agent annoncé : `Constat/1.0 (+https://github.com/lincyexe/constat)`.
- Le HTML du site n'est jamais renvoyé, ni gardé. Seuls des textes courts (300 caractères au maximum) sortent, et la page les affiche avec `textContent`.
- Cache d'un rapport : 10 minutes par adresse, avec la Cache API. La limite par IP utilise aussi la Cache API : elle est approximative (par centre de données) et la clé contient un SHA-256 de l'IP normalisée (préfixe `/64` en IPv6), jamais l'IP.

## 4. `Facts`

`null` signifie « impossible à savoir ». Ne jamais remplacer un inconnu par 0 ou `false`.

```js
{
  requestedUrl, finalUrl, fetchedAt,            // ISO 8601
  status, redirects: [url], responseMs,         // jusqu'aux en-têtes, depuis Cloudflare
  httpRedirectsToHttps: true|false|null,        // teste http://<hôte>/
  headers: { hsts, nosniff, frameProtection, compression }, // booléens ou null
  html: {
    bytes, truncated, lang, title, titleCount, description, viewport,
    canonical, robotsMeta, h1: [texte], headingLevels: [1,2,2,3],
    og: { title, description, image }, favicon,
    textLength,                                  // texte visible, hors script et style
    images: { total, missingAlt, withoutDimensions },
    links: { total, withoutName }, buttons: { total, withoutName },
    fields: { total, withoutLabel },
    mixedContent,                                // ressources http:// dans une page https://
    legalLink, privacyLink, contactLink,         // { text, href } ou null
    phone, email, form,                          // booléens
    trackers: [nom], consentTool: nom|null,
    generator, jsRendered                        // page presque vide remplie par JavaScript
  },
  resources: { found, measured, totalBytes, items: [{ url, type, bytes|null }] }, // type: image|script|style
  robotsTxt: true|false|null, robotsBlocksAll: true|false|null, sitemap: true|false|null
}
```

## 5. Règles

Une règle : `{ id, category, weight (1 à 3), evaluate(facts) → { status, detail, evidence? } }`.
`status` : `ok` | `improve` | `problem` | `unknown`. `detail` est une phrase avec le chiffre mesuré. `evidence` : 5 textes courts au maximum.
Si `html.jsRendered`, toute règle qui dépend du contenu visible rend `unknown` au lieu d'un faux problème.

| catégorie | id (poids) |
|---|---|
| `securite` | `https`(3) `https-redirect`(2) `mixed-content`(2) `hsts`(1) `nosniff`(1) `frame-protection`(1) |
| `mobile` (Mobile et vitesse) | `viewport`(3) `page-weight`(2) `heavy-images`(2) `response-time`(2) `compression`(1) `image-dimensions`(1) |
| `google` | `indexable`(3) `title`(3) `description`(2) `h1`(1) `social-preview`(1) `sitemap`(1) |
| `accessibilite` | `lang`(1) `image-alt`(2) `headings`(1) `link-names`(2) `field-labels`(2) |
| `confiance` | `legal`(3) `contact`(2) `privacy`(2) `trackers`(2) `favicon`(1) |

Seuils : poids total ≤ 1,5 Mo ok, ≤ 4 Mo à améliorer, au-delà problème · image ≥ 500 Ko lourde, ≥ 1 Mo problème · réponse ≤ 800 ms ok, ≤ 1 800 ms à améliorer · titre 15 à 65 caractères · description 70 à 170.
`trackers` : un traceur trouvé dans le HTML sans outil de consentement = `improve`, jamais `problem` : on ne voit pas ce qui se passe après le clic.
`legal`, `privacy` : on cherche un **lien**. Absent = « nous n'avons pas trouvé », jamais « vous êtes en infraction ». Ce n'est pas un avis juridique.

## 6. `Report`

```js
{
  version: 1, url, host, analyzedAt, demo: false,
  score,                    // 0 à 100, ou null si moins de la moitié du poids est vérifiable
  verdict,                  // une phrase
  capped: null | { max, reason },
  counts: { ok, improve, problem, unknown },
  categories: [{ id, label, score|null, counts }],
  findings: [{ id, category, weight, status, title, detail, evidence, why, fix, effort, who }],
  facts: { responseMs, totalBytes, measured, found, redirects, generator, jsRendered, truncated }
}
```

- Points : ok = 1, improve = 0,5, problem = 0, `unknown` ne compte pas. Note = 100 × Σ(points × poids) / Σ(poids), arrondie.
- Plafonds : pas de HTTPS → 40 au plus ; site caché à Google → 60 au plus.
- Tri : `problem`, `improve`, `unknown`, `ok`, puis poids décroissant.
- `effort` : `rapide` (moins d'une heure) | `moyen` (une demi-journée) | `long`. `who` : `vous` | `prestataire`.
- `title` dépend du statut (ex. « Votre site n'est pas sécurisé » / « Votre site est sécurisé »).
