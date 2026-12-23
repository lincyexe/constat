// Textes d'accompagnement en français simple, au vouvoiement, pour chaque règle.
// Chaque titre reste sous 60 caractères et chaque terme technique est expliqué entre parenthèses.

export const CATEGORIES = [
  { id: "securite", label: "Sécurité" },
  { id: "mobile", label: "Mobile et vitesse" },
  { id: "google", label: "Visibilité sur Google" },
  { id: "accessibilite", label: "Accessibilité" },
  { id: "confiance", label: "Confiance" },
];

export const ADVICE = {
  // --- Sécurité ---

  https: {
    titles: {
      ok: "Votre site utilise une connexion sécurisée",
      improve: "La connexion sécurisée mérite une vérification",
      problem: "Votre site n'est pas sécurisé (pas de HTTPS)",
      unknown: "Impossible de vérifier si le site est en HTTPS",
    },
    why: "Sans connexion HTTPS (le cadenas dans la barre d'adresse), les navigateurs affichent un avertissement «\u00a0Non sécurisé\u00a0» qui peut faire hésiter vos clients avant de vous contacter.",
    fix: "Activez un certificat de sécurité (HTTPS, souvent inclus gratuitement chez votre hébergeur). Si un prestataire gère le site, demandez-lui\u00a0: «\u00a0Pouvez-vous activer le certificat HTTPS et vérifier son renouvellement automatique\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  "https-redirect": {
    titles: {
      ok: "L'adresse non sécurisée redirige bien vers HTTPS",
      improve: "La redirection vers HTTPS mérite une vérification",
      problem: "L'ancienne adresse non sécurisée reste accessible",
      unknown: "Impossible de vérifier la redirection vers HTTPS",
    },
    why: "Quand un client tape le nom de votre site ou clique sur un ancien lien en http:// (sans chiffrement), il risque d'arriver sur une version non protégée avec un message d'alerte.",
    fix: "Activez la redirection automatique de http:// vers https:// dans le tableau de bord de votre hébergeur. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous rediriger automatiquement toutes les visites http:// vers https://\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  "mixed-content": {
    titles: {
      ok: "Tous les fichiers chargés sont bien sécurisés",
      improve: "Certains fichiers chargés méritent vérification",
      problem: "Des éléments non sécurisés cassent le cadenas",
      unknown: "Impossible de vérifier le contenu mixte de la page",
    },
    why: "Même avec une adresse en HTTPS (connexion chiffrée), une seule image ou police chargée en http:// suffit à faire disparaître le cadenas rassurant du navigateur.",
    fix: "Remplacez dans votre site les adresses d'images ou de fichiers qui commencent encore par http:// par https://. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous corriger les ressources en contenu mixte (liens http:// dans une page https://) sur la page d'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  hsts: {
    titles: {
      ok: "Le navigateur est forcé à rester en HTTPS",
      improve: "Le navigateur n'est pas forcé à rester en HTTPS",
      problem: "La protection HSTS est mal configurée",
      unknown: "Impossible de vérifier le forçage en HTTPS",
    },
    why: "Sans cette consigne automatique, un visiteur connecté sur un Wi-Fi public passe brièvement par une connexion non chiffrée avant d'être redirigé vers votre site sécurisé.",
    fix: "Une fois le HTTPS bien en place partout sur votre site, demandez à votre prestataire ou hébergeur\u00a0: «\u00a0Pouvez-vous activer l'en-tête HSTS (règle qui impose toujours la connexion sécurisée HTTPS)\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  nosniff: {
    titles: {
      ok: "Le navigateur respecte le type des fichiers envoyés",
      improve: "Protection sur le type de fichiers absente",
      problem: "Protection sur le type de fichiers défaillante",
      unknown: "Impossible de vérifier le contrôle de type de fichier",
    },
    why: "Cette protection simple évite qu'un navigateur prenne par erreur une image ou un fichier texte pour un programme exécutable, ce qui renforce la sécurité de vos visiteurs.",
    fix: "Demandez à votre prestataire ou à votre hébergeur\u00a0: «\u00a0Pouvez-vous ajouter l'en-tête HTTP X-Content-Type-Options: nosniff (consigne qui empêche le navigateur de deviner le type d'un fichier)\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  "frame-protection": {
    titles: {
      ok: "Votre site bloque son intégration dans un autre site",
      improve: "Votre site peut être intégré dans un autre site",
      problem: "Intégration externe non protégée",
      unknown: "Protection contre l'intégration externe non vérifiable",
    },
    why: "Sans cette protection, un site malveillant peut afficher votre page à l'intérieur d'un cadre caché pour tromper vos visiteurs au moment où ils cliquent.",
    fix: "Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous ajouter un en-tête X-Frame-Options ou CSP frame-ancestors (règle qui empêche d'autres sites d'encadrer vos pages)\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Mobile et vitesse ---

  viewport: {
    titles: {
      ok: "La page s'adapte à l'écran d'un téléphone",
      improve: "L'affichage sur téléphone est partiellement adapté",
      problem: "La page n'est pas adaptée aux téléphones",
      unknown: "Impossible de vérifier l'adaptation mobile",
    },
    why: "Beaucoup de clients cherchent votre adresse, votre numéro ou vos horaires depuis leur téléphone en marchant. Sans ce réglage, la page s'affiche en tout petit et oblige à zoomer sans arrêt.",
    fix: "Ajoutez le réglage mobile standard dans l'en-tête du site et laissez le zoom actif pour le confort de lecture. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous vérifier la balise viewport (réglage d'adaptation aux écrans de téléphone) de la page d'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  "page-weight": {
    titles: {
      ok: "La page d'accueil reste légère à charger",
      improve: "La page d'accueil est un peu lourde à charger",
      problem: "La page d'accueil est très lourde à charger",
      unknown: "Impossible de mesurer le poids de la page",
    },
    why: "Plus une page est lourde, plus elle met de temps à s'ouvrir sur un téléphone avec un réseau moyen, ce qui décourage les visiteurs pressés.",
    fix: "Allégez d'abord les photos les plus lourdes et retirez les animations, vidéos automatiques ou extensions inutiles sur la page d'accueil. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous réduire le poids de la page d'accueil sous 1,5 Mo en optimisant les images et les scripts (fichiers de code)\u00a0?\u00a0»",
    effort: "moyen",
    who: "prestataire",
  },

  "heavy-images": {
    titles: {
      ok: "Vos images ont un poids raisonnable",
      improve: "Certaines photos sont un peu lourdes",
      problem: "Des photos trop lourdes ralentissent l'affichage",
      unknown: "Impossible de mesurer le poids des images",
    },
    why: "Des photos publiées directement depuis un téléphone ou un appareil photo pèsent souvent plusieurs mégaoctets et font attendre vos clients avant de voir vos produits.",
    fix: "Réduisez vos photos avant de les envoyer sur le site (une largeur d'environ 1\u00a0600 pixels et un poids sous 300 Ko suffisent largement) avec un outil gratuit de compression. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous redimensionner et convertir les photos de l'accueil en WebP (format d'image plus léger)\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  "response-time": {
    titles: {
      ok: "Le serveur répond rapidement",
      improve: "Le serveur met un peu de temps à répondre",
      problem: "Le serveur répond lentement",
      unknown: "Impossible de mesurer le temps de réponse",
    },
    why: "Avant même d'afficher votre logo ou vos horaires, le visiteur attend la première réponse de votre hébergeur. Une attente trop longue donne l'impression que le site est en panne.",
    fix: "Activez un système de cache (mise en mémoire d'une version prête à l'envoi de votre page) et désactivez les extensions inutilisées. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous activer le cache serveur et vérifier ce qui ralentit la réponse au-delà de 800 ms\u00a0?\u00a0»",
    effort: "moyen",
    who: "prestataire",
  },

  compression: {
    titles: {
      ok: "La page est envoyée compressée pour aller plus vite",
      improve: "La compression de la page n'est pas activée",
      problem: "La compression serveur est défaillante",
      unknown: "Impossible de vérifier la compression serveur",
    },
    why: "Compresser le code de la page avant de l'envoyer (comme un dossier zippé) réduit les données à télécharger et accélère l'ouverture sur téléphone.",
    fix: "Demandez à votre hébergeur ou à votre prestataire\u00a0: «\u00a0Pouvez-vous activer la compression gzip ou Brotli (compression automatique des fichiers envoyés par le serveur) sur le site\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  "image-dimensions": {
    titles: {
      ok: "Les images réservent bien leur place à l'écran",
      improve: "Certaines images font bouger la page au chargement",
      problem: "Les images n'indiquent pas leurs dimensions",
      unknown: "Impossible de vérifier les dimensions des images",
    },
    why: "Quand la largeur et la hauteur d'une image ne sont pas indiquées à l'avance, le texte et les boutons sautent brusquement pendant le chargement, ce qui fait parfois cliquer au mauvais endroit sur téléphone.",
    fix: "Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous renseigner les attributs width et height (largeur et hauteur dans le code HTML) sur les images de la page d'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Visibilité sur Google ---

  indexable: {
    titles: {
      ok: "Votre site autorise son apparition sur Google",
      improve: "L'autorisation d'affichage sur Google est incertaine",
      problem: "Votre site demande à Google de ne pas l'afficher",
      unknown: "Impossible de vérifier si Google peut afficher le site",
    },
    why: "Un blocage oublié après la mise en ligne peut empêcher votre site d'apparaître dans les résultats de recherche, même quand un client cherche le nom exact de votre commerce.",
    fix: "Vérifiez dans les réglages de votre site que l'option «\u00a0Demander aux moteurs de recherche de ne pas indexer ce site\u00a0» est décochée. Demandez en urgence à votre prestataire\u00a0: «\u00a0Pouvez-vous retirer la balise noindex ou le blocage dans robots.txt (fichier de consignes pour Google) qui cache le site\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  title: {
    titles: {
      ok: "Le titre pour Google a une bonne longueur",
      improve: "Le titre pour Google mérite d'être ajusté",
      problem: "La page d'accueil n'a pas de titre pour Google",
      unknown: "Impossible de vérifier le titre pour Google",
    },
    why: "C'est la grande ligne bleue que voient vos futurs clients dans Google et dans l'onglet du navigateur. Un titre clair avec votre nom, votre métier et votre ville donne envie de cliquer.",
    fix: "Choisissez un seul titre entre 15 et 65 caractères (par exemple\u00a0: «\u00a0Boulangerie Exemple — Pains au levain à Mulhouse\u00a0») dans les réglages de votre page d'accueil. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous définir une balise title (titre affiché sur Google) unique entre 15 et 65 caractères\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  description: {
    titles: {
      ok: "Le résumé pour Google est bien renseigné",
      improve: "Le résumé pour Google mérite d'être ajusté",
      problem: "Aucun résumé n'est fourni pour les résultats Google",
      unknown: "Impossible de vérifier le résumé pour Google",
    },
    why: "Ces deux petites lignes sous le titre dans Google présentent vos spécialités, votre ville ou vos horaires avant même que le client ouvre votre site.",
    fix: "Rédigez une phrase simple de 70 à 170 caractères qui résume ce que vous proposez et où vous trouver, puis ajoutez-la dans les réglages de référencement (SEO) de l'accueil. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous renseigner la meta description (résumé affiché sous le lien dans Google) de la page d'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  h1: {
    titles: {
      ok: "La page d'accueil a un titre principal clair",
      improve: "La page d'accueil contient plusieurs titres principaux",
      problem: "La page d'accueil manque d'un titre principal",
      unknown: "Impossible de vérifier le titre principal de la page",
    },
    why: "Un seul grand titre visible tout en haut de la page aide à la fois vos visiteurs et les moteurs de recherche à comprendre en un coup d'œil votre activité.",
    fix: "Assurez-vous que le grand titre de votre page d'accueil utilise le niveau «\u00a0Titre 1\u00a0» (balise H1) et utilisez «\u00a0Titre 2\u00a0» ou «\u00a0Titre 3\u00a0» pour les autres sections. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous faire en sorte que la page d'accueil comporte exactement une balise H1 (titre principal)\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  "social-preview": {
    titles: {
      ok: "L'aperçu lors d'un partage est bien préparé",
      improve: "L'aperçu lors d'un partage est incomplet",
      problem: "Aucun aperçu n'est prévu pour le partage du lien",
      unknown: "Impossible de vérifier l'aperçu de partage",
    },
    why: "Quand un client envoie l'adresse de votre site sur WhatsApp, Facebook ou par SMS, un aperçu avec une belle photo et un résumé clair rend le lien bien plus accueillant.",
    fix: "Dans les réglages de partage de votre page d'accueil, renseignez un titre, une courte description et une belle photo de votre commerce. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous compléter les balises Open Graph (titre, description et photo pour le partage sur les réseaux)\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  sitemap: {
    titles: {
      ok: "Un plan du site est disponible pour Google",
      improve: "Aucun plan du site n'a été trouvé pour Google",
      problem: "Le plan du site pour Google est inaccessible",
      unknown: "Impossible de vérifier le plan du site pour Google",
    },
    why: "Un plan du site aide les moteurs de recherche à repérer toutes vos pages utiles (horaires, produits, contact) et à voir plus vite quand vous les mettez à jour.",
    fix: "Activez la génération automatique du plan du site dans votre outil de création de site ou votre extension de référencement. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous activer un fichier sitemap.xml (liste des pages du site pour Google) et l'indiquer dans robots.txt\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Accessibilité ---

  lang: {
    titles: {
      ok: "La langue de la page est bien déclarée",
      improve: "Le code de langue de la page est inhabituel",
      problem: "La langue de la page n'est pas indiquée",
      unknown: "Impossible de vérifier la langue de la page",
    },
    why: "Indiquer que la page est en français permet aux lecteurs vocaux utilisés par les personnes malvoyantes de prononcer vos textes correctement, et évite que le navigateur propose une traduction inutile.",
    fix: "Vérifiez la langue du site dans ses réglages généraux. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous ajouter l'attribut lang=\"fr\" (indication de la langue française) sur la balise html du site\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  "image-alt": {
    titles: {
      ok: "Les images ont toutes un texte descriptif",
      improve: "Quelques images manquent de texte descriptif",
      problem: "Plusieurs images n'ont pas de texte descriptif",
      unknown: "Impossible de vérifier les textes des images",
    },
    why: "Ce court texte invisible est lu à voix haute aux personnes malvoyantes et s'affiche si une photo ne charge pas. Il aide aussi Google à comprendre ce que montrent vos images.",
    fix: "Dans la médiathèque de votre site, ajoutez une description simple à chaque photo utile (par exemple\u00a0: «\u00a0Tarte aux pommes maison\u00a0») et laissez un texte vide uniquement pour les décors. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous ajouter les attributs alt (textes alternatifs) sur les images de l'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  headings: {
    titles: {
      ok: "Les titres de la page suivent un ordre logique",
      improve: "L'ordre des titres présente des sauts de niveau",
      problem: "Aucun titre ne structure la page d'accueil",
      unknown: "Impossible de vérifier la structure des titres",
    },
    why: "Des titres et sous-titres bien ordonnés (comme un sommaire) rendent la page plus facile à parcourir rapidement, notamment pour les personnes qui naviguent au clavier ou avec un lecteur vocal.",
    fix: "Enchaînez vos titres sans sauter de niveau (Titre 1, puis Titre 2, puis Titre 3) et ne choisissez pas un niveau de titre uniquement pour changer la taille des lettres. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous corriger la hiérarchie des titres H1 à H6 (niveaux de titres) sur la page d'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  "link-names": {
    titles: {
      ok: "Les liens et boutons sont clairement nommés",
      improve: "Quelques liens ou boutons manquent d'intitulé clair",
      problem: "Plusieurs liens ou boutons n'ont pas d'intitulé",
      unknown: "Impossible de vérifier les noms des liens et boutons",
    },
    why: "Un bouton composé seulement d'une icône (menu, téléphone, réseau social) sans texte associé reste muet pour les lecteurs vocaux utilisés par les personnes malvoyantes.",
    fix: "Ajoutez un intitulé clair à chaque lien ou bouton icône (par exemple «\u00a0Ouvrir le menu\u00a0» ou «\u00a0Notre page Instagram\u00a0»). Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous ajouter un attribut aria-label (intitulé lu par les lecteurs vocaux) aux liens et boutons sans texte\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  "field-labels": {
    titles: {
      ok: "Les champs de formulaire sont bien étiquetés",
      improve: "Un champ de formulaire manque d'étiquette claire",
      problem: "Des champs de formulaire manquent d'étiquette",
      unknown: "Impossible de vérifier les champs de formulaire",
    },
    why: "Quand chaque case à remplir porte une étiquette bien reliée (Nom, Téléphone, Message), tous vos clients — sur téléphone comme avec un lecteur vocal — peuvent vous écrire sans se tromper.",
    fix: "Vérifiez dans votre outil de formulaire que chaque champ affiche un vrai libellé visible (et pas seulement un exemple grisé qui disparaît quand on écrit). Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous associer une balise label (étiquette reliée au champ) à chaque champ de formulaire de l'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "prestataire",
  },

  // --- Confiance ---

  legal: {
    titles: {
      ok: "Un lien vers les mentions légales a été trouvé",
      improve: "Les mentions légales méritent d'être plus visibles",
      problem: "Mentions légales introuvables sur la page d'accueil",
      unknown: "Impossible de vérifier les mentions légales",
    },
    why: "Vos visiteurs veulent savoir rapidement à qui appartient le commerce derrière le site. Rendre les mentions légales faciles à trouver dès l'accueil inspire confiance.",
    fix: "Créez une page «\u00a0Mentions légales\u00a0» (nom de l'entreprise, adresse, SIRET, contact et nom de l'hébergeur) et placez un lien bien visible en bas de chaque page. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous ajouter ou rendre visible le lien Mentions légales dans le pied de page\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  contact: {
    titles: {
      ok: "Vos coordonnées sont faciles à trouver",
      improve: "Vos coordonnées mériteraient d'être plus directes",
      problem: "Aucun moyen de contact trouvé sur la page d'accueil",
      unknown: "Impossible de vérifier vos coordonnées de contact",
    },
    why: "Un client qui veut passer commande, réserver ou vérifier vos horaires doit pouvoir vous joindre en quelques secondes sans fouiller tout le site.",
    fix: "Affichez clairement votre numéro de téléphone, votre adresse ou un lien «\u00a0Contact\u00a0» dès le haut et le bas de la page d'accueil. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous mettre un numéro cliquable et un lien Contact bien visibles sur la page d'accueil\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },

  privacy: {
    titles: {
      ok: "Un lien vers la confidentialité a été trouvé",
      improve: "La politique de confidentialité est peu visible",
      problem: "Politique de confidentialité introuvable à l'accueil",
      unknown: "Impossible de vérifier la confidentialité",
    },
    why: "Vos clients apprécient de savoir comment vous utilisez leur e-mail, leur numéro ou les cookies (petits fichiers mémorisés par le site) lorsqu'ils remplissent un formulaire ou visitent votre site.",
    fix: "Créez une page «\u00a0Politique de confidentialité\u00a0» expliquant simplement quelles données sont recueillies, pourquoi et comment demander leur suppression, puis liez-la en bas de page. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous ajouter un lien Politique de confidentialité dans le pied de page\u00a0?\u00a0»",
    effort: "moyen",
    who: "vous",
  },

  trackers: {
    titles: {
      ok: "Aucun suivi sans outil de consentement détecté",
      improve: "Outil de suivi présent sans bandeau détecté",
      problem: "Outils de suivi détectés sans bandeau de choix",
      unknown: "Impossible de vérifier les outils de suivi",
    },
    why: "Beaucoup de visiteurs souhaitent pouvoir accepter ou refuser les outils de mesure d'audience ou de publicité. Comme notre analyse ne clique pas sur votre site, nous signalons simplement qu'aucun bandeau de choix n'a été repéré.",
    fix: "Demandez-vous d'abord si cet outil de suivi vous sert vraiment\u00a0; sinon, supprimez-le. Si vous le conservez, vérifiez qu'un bandeau permet d'accepter ou de refuser facilement avant son déclenchement. Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous vérifier la gestion du consentement pour les outils de suivi détectés, ou retirer ceux qui sont inutiles\u00a0?\u00a0»",
    effort: "moyen",
    who: "prestataire",
  },

  favicon: {
    titles: {
      ok: "Votre site affiche bien son icône dans l'onglet",
      improve: "Aucune icône d'onglet n'a été trouvée",
      problem: "L'icône d'onglet est absente",
      unknown: "Impossible de vérifier l'icône d'onglet",
    },
    why: "Cette petite icône affichée dans l'onglet du navigateur et dans les favoris donne un aspect soigné à votre site et aide vos clients à le retrouver parmi leurs onglets ouverts.",
    fix: "Ajoutez une version carrée simple de votre logo dans les réglages d'identité du site (souvent appelée «\u00a0Icône du site\u00a0» ou «\u00a0Favicon\u00a0»). Demandez à votre prestataire\u00a0: «\u00a0Pouvez-vous ajouter une icône d'onglet (favicon) aux couleurs du commerce\u00a0?\u00a0»",
    effort: "rapide",
    who: "vous",
  },
};

export function getAdvice(ruleId, status) {
  const entry = ADVICE[ruleId];
  if (!entry) {
    throw new Error(`Conseil manquant pour la règle "${ruleId}"`);
  }
  const title = entry.titles[status];
  if (!title) {
    throw new Error(`Titre manquant pour la règle "${ruleId}" et le statut "${status}"`);
  }
  return {
    title,
    why: entry.why,
    fix: entry.fix,
    effort: entry.effort,
    who: entry.who,
  };
}
