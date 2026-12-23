// Catalogue complet des textes français du moteur Constat.
// Conserve au caractère près la sortie française historique.

import { KB, MB, clipText } from "../rules/helpers.js";
import { FR_ADVICE } from "./fr-advice.js";

const format = {
  int(number) {
    return Math.round(number)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  },
  bytes(bytes) {
    if (bytes >= MB) {
      return `${(bytes / MB).toFixed(1).replace(".", ",")} Mo`;
    }
    if (bytes >= KB) {
      return `${format.int(Math.round(bytes / KB))} Ko`;
    }
    return `${format.int(bytes)} octets`;
  },
};

const categories = [
  { id: "securite", label: "Sécurité" },
  { id: "mobile", label: "Mobile et vitesse" },
  { id: "google", label: "Visibilité sur Google" },
  { id: "accessibilite", label: "Accessibilité" },
  { id: "confiance", label: "Confiance" },
];

const caps = {
  https: "Votre site n'utilise pas de connexion sécurisée HTTPS.",
  indexable: "Votre site demande à Google de ne pas l'afficher.",
};

const OG_LABELS = {
  title: "le titre",
  description: "la description",
  image: "l'image",
};

const CONTACT_LABELS = {
  phone: "un numéro de téléphone",
  email: "une adresse e-mail",
  form: "un formulaire de contact",
  contactLink: "un lien de contact",
};

function pageWeightScope(measured, found) {
  return typeof found === "number" && found > 0
    ? `, sur ${measured} ressources mesurées sur ${found}`
    : "";
}

function measuredImagesLabel(measured) {
  return measured > 1 ? `${measured} images mesurées` : "1 image mesurée";
}

const details = {
  // Partagés et preuves formatées
  jsRendered: () =>
    "Cette page est remplie par JavaScript\u00a0: son contenu visible n'a pas pu être vérifié.",
  resourceSize: ({ url, bytes }) =>
    clipText(`${clipText(url || "ressource", 260)} (${format.bytes(bytes)})`),
  headingSkip: ({ from, to }) => `H${from} vers H${to}`,

  // Sécurité
  "https.unknown": () => "L'adresse finale du site n'a pas pu être déterminée.",
  "https.ok": () => "La page s'affiche bien en HTTPS (connexion chiffrée).",
  "https.problem": () =>
    "La page s'affiche en HTTP, sans chiffrement (pas de cadenas de sécurité).",

  "httpsRedirect.unknown": () =>
    "Nous n'avons pas pu vérifier si l'adresse en http:// redirige vers https://.",
  "httpsRedirect.ok": () =>
    "Une visite sur http:// redirige automatiquement vers https://.",
  "httpsRedirect.problem": () =>
    "L'adresse en http:// ne redirige pas automatiquement vers https://.",

  "mixedContent.noUrl": () =>
    "Impossible de vérifier le contenu mixte sans connaître l'adresse finale.",
  "mixedContent.notHttps": () =>
    "La page n'est pas en HTTPS\u00a0: la vérification du contenu mixte ne s'applique pas encore.",
  "mixedContent.unknown": () =>
    "Impossible de vérifier si la page charge des fichiers non sécurisés.",
  "mixedContent.invalid": () =>
    "Impossible d'interpréter la mesure du contenu mixte.",
  "mixedContent.ok": () =>
    "Aucune ressource chargée en HTTP non sécurisé n'a été trouvée.",
  "mixedContent.problem": ({ count }) => {
    const s = count > 1 ? "s" : "";
    return `${count} ressource${s} chargée${s} en HTTP non sécurisé sur une page HTTPS.`;
  },

  "hsts.unknown": () =>
    "Impossible de vérifier si l'en-tête de sécurité HSTS est activé.",
  "hsts.ok": () => "L'en-tête de sécurité HSTS est bien activé.",
  "hsts.improve": () => "L'en-tête de sécurité HSTS n'a pas été détecté.",

  "nosniff.unknown": () =>
    "Impossible de vérifier la présence de l'en-tête X-Content-Type-Options.",
  "nosniff.ok": () =>
    "L'en-tête de sécurité X-Content-Type-Options (nosniff) est bien présent.",
  "nosniff.improve": () =>
    "L'en-tête de sécurité X-Content-Type-Options (nosniff) n'a pas été détecté.",

  "frameProtection.unknown": () =>
    "Impossible de vérifier si le site bloque son affichage dans un cadre externe.",
  "frameProtection.ok": () =>
    "La protection contre l'affichage dans un autre site est bien active.",
  "frameProtection.improve": () =>
    "Aucune protection contre l'affichage dans un cadre externe n'a été détectée.",

  // Mobile et vitesse
  "viewport.unknown": () => "Impossible de vérifier l'adaptation mobile de la page.",
  "viewport.missing": () =>
    "Aucune balise viewport (adaptation mobile) n'a été trouvée.",
  "viewport.noDeviceWidth": () =>
    "La balise viewport est présente mais n'adapte pas la largeur à l'écran du téléphone.",
  "viewport.blocksZoom": () =>
    "La balise viewport est présente mais empêche le visiteur de zoomer sur téléphone.",
  "viewport.ok": () =>
    "Une balise viewport (adaptation mobile) valide a été trouvée.",

  "pageWeight.unknown": () =>
    "Impossible de mesurer le poids total de la page d'accueil.",
  "pageWeight.noneMeasured": ({ found }) =>
    `Aucune des ${found} ressources de la page n'a pu être mesurée.`,
  "pageWeight.tooFewMeasured": ({ totalBytes, measured, found }) =>
    `Au moins ${format.bytes(totalBytes)}, mais trop peu de fichiers ont pu être pesés (${measured} sur ${found}) pour conclure.`,
  "pageWeight.ok": ({ totalBytes, measured, found }) =>
    `Poids total mesuré\u00a0: ${format.bytes(totalBytes)} (conseillé\u00a0: 1,5 Mo au maximum)${pageWeightScope(measured, found)}.`,
  "pageWeight.improve": ({ totalBytes, measured, found }) =>
    `Poids total mesuré\u00a0: ${format.bytes(totalBytes)} (conseillé\u00a0: 1,5 Mo au maximum)${pageWeightScope(measured, found)}.`,
  "pageWeight.problem": ({ totalBytes, measured, found }) =>
    `Poids total mesuré\u00a0: ${format.bytes(totalBytes)} (au-delà de 4 Mo, le chargement devient très lourd)${pageWeightScope(measured, found)}.`,

  "heavyImages.unknown": () =>
    "Impossible de vérifier le poids des images de la page.",
  "heavyImages.unmeasuredHtmlImages": () =>
    "Les images présentes sur la page n'ont pas pu être mesurées.",
  "heavyImages.noImages": () => "Aucune image sur cette page.",
  "heavyImages.noneMeasured": ({ count }) =>
    `Impossible de mesurer le poids des ${count} images trouvées.`,
  "heavyImages.problem": ({ count, maxBytes, measured }) => {
    const s = count > 1 ? "s" : "";
    const nt = count > 1 ? "nt" : "";
    return `${count} image${s} dépasse${nt} 1 Mo (la plus lourde pèse ${format.bytes(maxBytes)}) sur ${measuredImagesLabel(measured)}.`;
  },
  "heavyImages.improve": ({ count, maxBytes, measured }) => {
    const s = count > 1 ? "s" : "";
    const nt = count > 1 ? "nt" : "";
    return `${count} image${s} pèse${nt} entre 500 Ko et 1 Mo (la plus lourde pèse ${format.bytes(maxBytes)}) sur ${measuredImagesLabel(measured)}.`;
  },
  "heavyImages.ok": ({ maxBytes, measured }) =>
    `Aucune image trop lourde sur ${measuredImagesLabel(measured)} (la plus lourde pèse ${format.bytes(maxBytes)}).`,

  "responseTime.unknown": () =>
    "Le temps de réponse du serveur n'a pas pu être mesuré.",
  "responseTime.ok": ({ ms }) =>
    `Temps de réponse mesuré\u00a0: ${format.int(ms)} ms (conseillé\u00a0: 800 ms au maximum).`,
  "responseTime.improve": ({ ms }) =>
    `Temps de réponse mesuré\u00a0: ${format.int(ms)} ms (conseillé\u00a0: 800 ms au maximum).`,
  "responseTime.problem": ({ ms }) =>
    `Temps de réponse mesuré\u00a0: ${format.int(ms)} ms (au-delà de 1\u00a0800 ms, l'attente devient sensible).`,

  "compression.unknown": () =>
    "Impossible de vérifier si le serveur compresse la page.",
  "compression.ok": () =>
    "La compression du serveur (gzip ou Brotli) est active.",
  "compression.smallPage": () =>
    "La page est si légère que la compression n'apporterait rien.",
  "compression.improve": () =>
    "La page est envoyée sans compression (gzip ou Brotli).",

  "imageDimensions.unknown": () =>
    "Impossible de vérifier les dimensions des images.",
  "imageDimensions.unknownCount": () =>
    "Impossible de compter les images de la page.",
  "imageDimensions.noImages": () => "Aucune image sur cette page.",
  "imageDimensions.unknownMissing": () =>
    "Impossible de vérifier si les images indiquent leurs dimensions.",
  "imageDimensions.ok": ({ total }) =>
    total === 1
      ? "L'unique image de la page indique ses dimensions."
      : `Toutes les ${total} images indiquent leurs dimensions.`,
  "imageDimensions.improve": ({ missing, total }) => {
    const s = missing > 1 ? "s" : "";
    const nt = missing > 1 ? "nt" : "";
    const poss = missing > 1 ? "leurs" : "ses";
    return `${missing} image${s} sur ${total} n'indique${nt} pas ${poss} dimensions (largeur et hauteur).`;
  },

  // Visibilité sur Google
  "indexable.bothBlocked": () =>
    "Le fichier robots.txt et la balise meta robots (noindex) empêchent Google d'afficher ce site.",
  "indexable.robotsBlocked": () =>
    "Le fichier robots.txt interdit à Google d'explorer votre site.",
  "indexable.metaNoindex": () =>
    "Une balise «\u00a0noindex\u00a0» sur la page d'accueil demande à Google de ne pas la référencer.",
  "indexable.unknown": () =>
    "Impossible de vérifier complètement si Google est autorisé à afficher votre site.",
  "indexable.ok": () =>
    "Aucun blocage d'indexation (noindex ou robots.txt) n'a été détecté.",

  "title.unknown": () => "Impossible de vérifier le titre de la page d'accueil.",
  "title.missing": () =>
    "Aucun titre (balise title) n'a été trouvé sur la page d'accueil.",
  "title.multiple": ({ count }) =>
    `${count} balises titre ont été trouvées sur la page d'accueil (il n'en faut qu'une seule).`,
  "title.tooShort": ({ length }) => {
    const s = length > 1 ? "s" : "";
    return `Le titre compte ${length} caractère${s}, c'est trop court (conseillé\u00a0: entre 15 et 65 caractères).`;
  },
  "title.tooLong": ({ length }) =>
    `Le titre compte ${length} caractères, c'est trop long (conseillé\u00a0: entre 15 et 65 caractères).`,
  "title.ok": ({ length }) =>
    `Le titre compte ${length} caractères (conseillé\u00a0: entre 15 et 65 caractères).`,

  "description.unknown": () =>
    "Impossible de vérifier le résumé pour Google (meta description).",
  "description.missing": () =>
    "Aucune balise de description (meta description) n'a été trouvée sur la page d'accueil.",
  "description.tooShort": ({ length }) => {
    const s = length > 1 ? "s" : "";
    return `La description compte ${length} caractère${s}, c'est trop court (conseillé\u00a0: entre 70 et 170 caractères).`;
  },
  "description.tooLong": ({ length }) =>
    `La description compte ${length} caractères, c'est trop long (conseillé\u00a0: entre 70 et 170 caractères).`,
  "description.ok": ({ length }) =>
    `La description compte ${length} caractères (conseillé\u00a0: entre 70 et 170 caractères).`,

  "h1.unknown": () => "Impossible de vérifier le titre principal de la page.",
  "h1.unknownCount": () =>
    "Impossible de compter les titres principaux (balises H1) de la page.",
  "h1.missing": () =>
    "Aucun titre principal (balise H1) n'a été trouvé sur la page d'accueil.",
  "h1.multiple": ({ count }) =>
    `${count} titres principaux (balises H1) ont été trouvés\u00a0; un seul est conseillé.`,
  "h1.ok": () =>
    "1 titre principal (balise H1) a été trouvé sur la page d'accueil.",

  "socialPreview.unknown": () =>
    "Impossible de vérifier les informations d'aperçu de partage (Open Graph).",
  "socialPreview.ok": () =>
    "Titre, description et image de partage (Open Graph) sont tous présents.",
  "socialPreview.none": () =>
    "Aucune information de partage (Open Graph) n'a été trouvée sur la page.",
  "socialPreview.incomplete": ({ missing }) => {
    const labels = missing.map((item) => OG_LABELS[item] || item);
    return `Aperçu de partage (Open Graph) incomplet\u00a0: il manque ${labels.join(" et ")}.`;
  },

  "sitemap.unknown": () =>
    "La vérification du fichier sitemap (plan du site) n'a pas pu aboutir.",
  "sitemap.ok": () => "Un plan du site (sitemap.xml) a été trouvé.",
  "sitemap.improve": () => "Aucun plan du site (sitemap.xml) n'a été trouvé.",

  // Accessibilité
  "lang.unknown": () => "Impossible de vérifier la langue déclarée sur la page.",
  "lang.missing": () =>
    "Aucune langue n'est déclarée dans le code de la page (attribut lang).",
  "lang.invalid": ({ lang }) =>
    `Le code de langue «\u00a0${lang}\u00a0» ne suit pas le format standard (par exemple «\u00a0fr\u00a0»).`,
  "lang.ok": ({ lang }) => `Langue déclarée\u00a0: «\u00a0${lang}\u00a0».`,

  "imageAlt.unknown": () =>
    "Impossible de vérifier les textes descriptifs des images.",
  "imageAlt.unknownCount": () => "Impossible de compter les images de la page.",
  "imageAlt.noImages": () => "Aucune image sur cette page.",
  "imageAlt.unknownMissing": () =>
    "Impossible de vérifier les textes alternatifs des images.",
  "imageAlt.ok": ({ total }) =>
    total === 1
      ? "L'unique image de la page a bien un texte alternatif (attribut alt)."
      : `Toutes les ${total} images ont un texte alternatif (attribut alt).`,
  "imageAlt.missing": ({ missing, total }) => {
    const s = missing > 1 ? "s" : "";
    const verb = missing > 1 ? "n'ont" : "n'a";
    return `${missing} image${s} sur ${total} ${verb} pas de texte alternatif (attribut alt).`;
  },

  "headings.unknown": () =>
    "Impossible de vérifier la structure des titres de la page.",
  "headings.unknownLevels": () =>
    "Impossible de lire les niveaux de titres de la page.",
  "headings.missing": () =>
    "Aucun titre (niveaux H1 à H6) n'a été trouvé pour structurer la page.",
  "headings.ok": ({ count, min, max }) => {
    const s = count > 1 ? "s" : "";
    const range = min === max ? `niveau ${min}` : `niveaux ${min} à ${max}`;
    return `${count} titre${s} bien ordonné${s} (${range}) sans saut de niveau.`;
  },
  "headings.skips": ({ count, firstFrom, firstTo }) => {
    const s = count > 1 ? "s" : "";
    return `${count} saut${s} de niveau détecté${s} dans les titres (par exemple H${firstFrom} vers H${firstTo}).`;
  },

  "linkNames.unknown": () =>
    "Impossible de vérifier les noms des liens et boutons.",
  "linkNames.unknownCount": () =>
    "Impossible de compter les liens et boutons de la page.",
  "linkNames.incomplete": () =>
    "Les données sur les liens et boutons sont incomplètes.",
  "linkNames.none": () => "Aucun lien ni bouton sur cette page.",
  "linkNames.ok": ({ total }) =>
    total === 1
      ? "L'unique lien ou bouton de la page a bien un nom lisible."
      : `Tous les ${total} liens et boutons ont un nom lisible.`,
  "linkNames.missing": ({ missing, total }) => {
    const s = missing > 1 ? "s" : "";
    const verb = missing > 1 ? "n'ont" : "n'a";
    return `${missing} lien${s} ou bouton${s} sur ${total} ${verb} pas de nom lisible.`;
  },

  "fieldLabels.unknown": () =>
    "Impossible de vérifier les champs de formulaire.",
  "fieldLabels.unknownCount": () =>
    "Impossible de compter les champs de formulaire de la page.",
  "fieldLabels.none": () => "Aucun champ de formulaire sur cette page.",
  "fieldLabels.unknownMissing": () =>
    "Impossible de vérifier les étiquettes des champs de formulaire.",
  "fieldLabels.ok": ({ total }) =>
    total === 1
      ? "L'unique champ de formulaire trouvé a une étiquette claire."
      : `Les ${total} champs de formulaire trouvés ont tous une étiquette claire.`,
  "fieldLabels.missing": ({ missing, total }) => {
    const s = missing > 1 ? "s" : "";
    const verb = missing > 1 ? "n'ont" : "n'a";
    return `${missing} champ${s} de formulaire sur ${total} ${verb} pas d'étiquette associée.`;
  },

  // Confiance
  "legal.unknown": () =>
    "Impossible de vérifier la présence d'un lien vers les mentions légales.",
  "legal.ok": () =>
    "Un lien vers les mentions légales a été trouvé sur la page d'accueil.",
  "legal.truncated": () =>
    "La page est trop longue pour être lue en entier\u00a0: nous n'avons pas trouvé de lien vers les mentions légales dans la partie analysée.",
  "legal.missing": () =>
    "Nous n'avons pas trouvé de lien vers les mentions légales sur la page d'accueil.",

  "contact.unknown": () =>
    "Impossible de vérifier vos moyens de contact sur la page d'accueil.",
  "contact.allUnknown": () =>
    "Les informations de contact n'ont pas pu être vérifiées.",
  "contact.truncated": () =>
    "La page est trop longue pour être lue en entier\u00a0: nous n'avons pas trouvé de moyen de contact dans la partie analysée.",
  "contact.missing": () =>
    "Nous n'avons trouvé ni téléphone, ni e-mail, ni formulaire, ni lien de contact sur la page d'accueil.",
  "contact.ok": ({ found }) => {
    const labels = found.map((item) => CONTACT_LABELS[item] || item);
    const summary =
      labels.length === 1
        ? labels[0]
        : `${labels.slice(0, -1).join(", ")} et ${labels[labels.length - 1]}`;
    return `Trouvé sur la page d'accueil\u00a0: ${summary}.`;
  },

  "privacy.unknown": () =>
    "Impossible de vérifier la présence d'un lien vers la politique de confidentialité.",
  "privacy.ok": () =>
    "Un lien vers la politique de confidentialité a été trouvé sur la page d'accueil.",
  "privacy.truncated": () =>
    "La page est trop longue pour être lue en entier\u00a0: nous n'avons pas trouvé de lien vers une politique de confidentialité dans la partie analysée.",
  "privacy.missing": () =>
    "Nous n'avons pas trouvé de lien vers une politique de confidentialité sur la page d'accueil.",

  "trackers.unknown": () =>
    "Impossible de vérifier la présence d'outils de suivi dans le code de la page.",
  "trackers.none": () =>
    "Aucun outil de suivi ou publicitaire connu n'a été détecté dans le code de la page.",
  "trackers.withConsent": ({ count, consentTool }) => {
    const s = count > 1 ? "s" : "";
    return `${count} outil${s} de suivi détecté${s}, avec un outil de consentement identifié (${consentTool}).`;
  },
  "trackers.withoutConsent": ({ count }) => {
    const s = count > 1 ? "s" : "";
    return `${count} outil${s} de suivi détecté${s} dans le code sans outil de consentement identifié.`;
  },

  "favicon.unknown": () =>
    "Impossible de vérifier l'icône d'onglet (favicon) du site.",
  "favicon.ok": () => "Une icône de site (favicon) a été trouvée.",
  "favicon.improve": () =>
    "Aucune icône de site (favicon) n'a été déclarée sur la page d'accueil.",
};

function verdict({ score, capped, counts, blockerTitle, firstTitle, jsRendered }) {
  if (score === null) {
    if (jsRendered === true) {
      return "Votre page dépend fortement de JavaScript\u00a0: trop peu d'éléments ont pu être vérifiés pour calculer une note fiable.";
    }
    return "Trop peu d'éléments ont pu être vérifiés pour calculer une note fiable pour votre site.";
  }

  if (capped) {
    if (counts.problem === 1) {
      return `Votre site présente 1 point bloquant majeur\u00a0: «\u00a0${blockerTitle}\u00a0» (note plafonnée à ${score}/100).`;
    }
    return `Votre site présente ${counts.problem} points importants à corriger en priorité, à commencer par «\u00a0${blockerTitle}\u00a0» (note plafonnée à ${score}/100).`;
  }

  let intro = "Votre site demande plusieurs corrections";
  if (score >= 75) {
    intro = "Votre site est globalement solide";
  } else if (score >= 50) {
    intro = "Votre site a de bonnes bases";
  }

  if (counts.problem === 1) {
    return `${intro}, mais 1 point important mérite une correction rapide\u00a0: «\u00a0${firstTitle}\u00a0».`;
  }
  if (counts.problem > 1) {
    return `${intro}, mais ${counts.problem} points importants méritent une correction rapide, à commencer par «\u00a0${firstTitle}\u00a0».`;
  }
  if (counts.improve === 1) {
    return `Aucun problème grave détecté, seul 1 point reste à améliorer\u00a0: «\u00a0${firstTitle}\u00a0».`;
  }
  if (counts.improve > 1) {
    return `Aucun problème grave détecté, mais ${counts.improve} points peuvent être améliorés, en commençant par «\u00a0${firstTitle}\u00a0».`;
  }
  if (counts.unknown === 0) {
    return "Bravo\u00a0: tous les points vérifiés sont au vert sur votre page d'accueil.";
  }
  if (counts.unknown === 1) {
    return "Tous les points vérifiés sont au vert sur votre page d'accueil (1 point n'a pas pu être vérifié).";
  }
  return `Tous les points vérifiés sont au vert sur votre page d'accueil (${counts.unknown} points n'ont pas pu être vérifiés).`;
}

export default {
  categories,
  advice: FR_ADVICE,
  details,
  verdict,
  caps,
  format,
};
