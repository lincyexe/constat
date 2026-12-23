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

## 7. Langues

Le moteur ne contient plus de phrases. Une règle rend `{ status, detail: { key, params }, evidence }`.

| Fichier | Contenu |
|---|---|
| `lib/i18n/fr.js`, `lib/i18n/en.js` | `{ categories, advice, details, verdict, caps, format }`, mêmes clés dans les deux |
| `lib/i18n/index.js` | `getTexts(lang)` ; langue inconnue → erreur claire |

- `buildReport(facts, { lang = "fr", demo })` rend exactement la section 6, plus `lang`. En français, la sortie ne change pas d'un caractère : `web/data/exemple.json` le prouve (seul `lang` s'ajoute).
- Le **jugement ne dépend jamais de la langue du rapport**, seulement des faits.
- `format` : octets (`1,5 Mo` / `1.5 MB`) et nombres (`1 800` / `1,800`).
- L'anglais est écrit pour un propriétaire de site, sans jargon, pas traduit mot à mot.

### Règles pour un site du monde entier

- `legal` : absence = `problem` si le site est français ou allemand (`lang` commençant par `fr` ou `de`, ou domaine en `.fr`, `.de`, `.at`), sinon `improve`. Un lien « Terms », « Legal », « Imprint », « Aviso legal », « Note legali »… suffit.
- `privacy`, `contact` : reconnaître au moins l'anglais, l'allemand, l'espagnol, l'italien, le portugais et le néerlandais. « contacts » au milieu d'une longue phrase n'est pas un lien de contact.
- Téléphone : un lien `tel:` suffit, ou un numéro international visible (`+44 20 7946 0958`), ou un numéro français.

## 8. Ligne de commande

`bin/constat.js`, Node 22 ou plus, **aucune dépendance**. `npx github:lincyexe/constat example.com`.

```
constat <url> [options]
  --lang en|fr         langue du rapport (défaut : en)
  --format text|json|markdown   (défaut : text)
  --output <fichier>   écrit le rapport dans un fichier
  --min-score <0-100>  code de sortie 1 si la note est inférieure
  --fail-on <ids>      code de sortie 1 si une de ces règles est en `problem` (liste séparée par des virgules)
  --ignore <ids>       retire ces règles du rapport et de la note
  --allow-local        autorise localhost, les IP privées et tous les ports (site en développement)
  --verbose            affiche aussi les points bons et tous les conseils
  --no-color, --help, --version
```

Codes de sortie : `0` tout va bien · `1` seuil non atteint · `2` mauvaise utilisation · `3` analyse impossible. Le rapport va sur stdout, les messages sur stderr. Couleurs seulement dans un terminal, et `NO_COLOR` est respecté. Tout texte venu du site est nettoyé de ses caractères de contrôle (pas d'injection de séquences de terminal) et échappé en Markdown.

`collect(input, { allowLocal, viaCloudflare })` : `allowLocal` (défaut `false`) relâche le garde pour la machine de l'utilisateur, jamais dans `functions/`. `viaCloudflare` (défaut `false`, `true` dans `functions/`) garde `compression = null` derrière Cloudflare ; ailleurs, l'absence de compression est un vrai fait. Agent annoncé en ligne de commande : le même.
Une note `null` avec `--min-score` → code 3 et une explication, jamais un succès silencieux.

`index.js` à la racine : `audit(url, options)` → `Report`, `AuditError`, `RULE_IDS`. Déclaré dans `exports` de `package.json`.

## 9. Action GitHub

`action.yml` à la racine, `runs.using: node24`, `main: action/index.js`, sans dépendance ni étape de construction.
Entrées : `url` (obligatoire), `lang` (`en`), `min-score`, `fail-on`, `ignore`, `allow-local` (`false`). Sorties : `score`, `problems`, `report` (chemin d'un fichier JSON).
Écrit le rapport en Markdown dans le résumé du job, une annotation `::error` ou `::warning` par point `problem` (titre et correction, échappés selon les règles de GitHub), et échoue selon `min-score` et `fail-on`. Sans seuil, elle n'échoue que si l'analyse est impossible.

## 10. Rapport HTML autonome

L'atout de Constat : un beau rapport qu'on envoie à un client. `--format html --output report.html`.

- `lib/html-report.js` exporte `renderHtml(report, { lang, author })` → une page HTML complète dans une seule chaîne : CSS et polices intégrés, **aucune requête réseau**, lisible depuis un dossier, un courriel ou GitHub Pages.
- Mêmes vues que le site (`web/js/rapport.js` et voisins), rendues dans Node par un petit document de remplacement (`lib/html-report/document.js`). Pas de second dessin à entretenir.
- Contenu sans JavaScript. Un seul petit script facultatif ouvre les points repliés à l'impression ; la page porte une CSP `default-src 'none'` avec les empreintes exactes du script et des styles.
- `--author "Jane Doe, web designer"` ajoute « Prepared by … » dans l'en-tête. Pied de page discret : « Made with Constat », lien vers le dépôt.
- `<meta name="robots" content="noindex">` : le rapport d'un client n'a pas à sortir dans Google.
- Tout texte venu du site analysé est échappé ; un lien ne peut être que `https:`, `http:` ou une ancre.

## 11. Pour les agents de code et les README

- `--format prompt` : consignes en Markdown à coller dans un agent de code. Points à corriger par ordre d'importance, avec ce qui a été mesuré, la correction et la commande qui vérifie chaque point (`--fail-on <id>`). Ce qui vient du site est présenté comme une donnée, dans un bloc délimité, jamais comme une consigne.
- `--badge <fichier.svg>` : un badge « constat | 92/100 » au format habituel des README, dessiné sans service extérieur, avec un texte lisible par un lecteur d'écran.

## 12. Site en anglais

- `/en/` (accueil et rapport) et `/en/how-it-works` ; `/` et `/methode` restent en français. `hreflang` dans les deux sens, lien de langue visible, plan du site à jour.
- Les vues lisent leurs textes dans `web/js/textes.js` selon `<html lang>`. En français, rien ne change à l'écran.
- `/api/audit?url=…&lang=en` : `lang` vaut `fr` (défaut) ou `en`, sinon `400 bad_url`. La clé de cache contient la langue. `web/data/example.en.json` : le même commerce fictif, rapport en anglais.
