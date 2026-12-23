// All the texts of the interface (French and English) and the local formats.

const NUMBER_FORMATTERS = {
  fr: new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }),
};

const DATE_FORMATTERS = {
  fr: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }),
  en: new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeStyle: 'short' }),
};

export function normalizeLang(lang) {
  return String(lang || '').toLowerCase().startsWith('en') ? 'en' : 'fr';
}

export function formatNumber(value, lang = 'fr') {
  return NUMBER_FORMATTERS[normalizeLang(lang)].format(value);
}

export function formatBytesLocale(bytes, lang = 'fr') {
  const code = normalizeLang(lang);
  if (bytes >= 1024 * 1024) {
    const unit = code === 'en' ? 'MB' : 'Mo';
    return `${formatNumber(bytes / 1024 / 1024, code)} ${unit}`;
  }
  const kb = Math.ceil(bytes / 1024);
  return code === 'en' ? `${formatNumber(kb, code)} KB` : `${kb} Ko`;
}

export function formatSecondsLocale(ms, lang = 'fr') {
  return `${formatNumber(ms / 1000, lang)} s`;
}

export function formatDateLocale(iso, lang = 'fr') {
  if (!iso) return '';
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? '' : DATE_FORMATTERS[normalizeLang(lang)].format(parsed);
}

export function pluralLocale(count, one, many, lang = 'fr') {
  const isPlural = normalizeLang(lang) === 'en' ? count !== 1 : count > 1;
  return `${count} ${isPlural ? many : one}`;
}

export const TEXTS = {
  fr: {
    lang: 'fr',
    homePath: '/',
    methodPath: '/methode',
    exampleQuery: '?exemple',
    exampleDataPath: '/data/example.fr.json',
    status: {
      problem: { label: 'À corriger', mark: 'croix' },
      improve: { label: 'À améliorer', mark: 'barre' },
      unknown: { label: 'Non vérifiable', mark: 'question' },
      ok: { label: 'Bon', mark: 'coche' },
    },
    effort: {
      quick: "Moins d'une heure",
      medium: 'Une demi-journée',
      long: "Plus d'une demi-journée",
    },
    who: {
      owner: 'Vous-même',
      developer: 'La personne qui gère votre site',
    },
    report: {
      demoTitle: "Rapport d'exemple.",
      demoBody: " Ce commerce est fictif : la boulangerie et son site n'existent pas. ",
      demoLink: 'Analyser un vrai site',
      headingPrefix: 'Constat du site ',
      analyzedOn: (date) => `Page analysée le ${date}`,
      preparedBy: (author) => `Préparé par ${author}`,
      resultLabel: 'Résultat',
      scorePrefix: 'Note : ',
      noScore: 'Pas de note',
      capped: (max) => `Note limitée à ${max} sur 100. `,
      whyNoScoreJs: 'Cette page se remplit avec du JavaScript, que Constat ne lance pas : il en voit trop peu. ',
      whyNoScoreOther: 'Trop peu de points ont pu être vérifiés sur cette page. ',
      whyNoScoreSuffix: 'Donner une note serait trompeur. Les points vérifiés restent valables.',
      totals: {
        problem: (n) => `${n} à corriger`,
        improve: (n) => `${n} à améliorer`,
        ok: (n) => pluralLocale(n, 'bon point', 'bons points', 'fr'),
        unknown: (n) => pluralLocale(n, 'non vérifiable', 'non vérifiables', 'fr'),
      },
      priorities: [
        'Rien à corriger parmi les points vérifiés',
        "La chose à corriger d'abord",
        "Les 2 choses à corriger d'abord",
        "Les 3 choses à corriger d'abord",
      ],
      themesTitle: 'Note par thème',
      outOf100: ' sur 100',
      themeUnverifiable: 'Non vérifiable',
      themeNothing: 'Rien à corriger',
      measuresTitle: 'Mesures',
      measures: {
        responseTime: 'Temps de réponse',
        pageWeight: 'Poids mesuré',
        filesMeasured: 'Fichiers mesurés',
        filesOf: (measured, found) => `${measured} sur ${found}`,
        redirects: 'Redirections',
        generator: 'Fabriqué avec',
      },
      truncated: 'Page très longue : seul le début a été lu.',
      problemTitle: 'Ce qui coince',
      problemEmpty: 'Rien à signaler sur les points vérifiés.',
      goodTitle: 'Ce qui va',
      goodEmpty: "Aucun bon point n'a pu être confirmé.",
      unknownTitle: "Ce que Constat n'a pas pu vérifier",
      unknownIntro: 'Ces points ne comptent pas dans la note, ni en bien ni en mal. Le site a peut-être tout bon : demandez à la personne qui le gère.',
      legalNote: "Constat regarde une seule page et ne donne pas d'avis juridique. ",
      legalLink: 'Comment la note est calculée',
    },
    point: {
      found: 'Constaté',
      why: "Pourquoi c'est important",
      fix: 'Comment corriger',
      effort: 'Temps estimé',
      who: 'Par qui',
      theme: 'Thème',
    },
    sketch: {
      title: 'Où ça coince',
      caption: 'Croquis de principe. Les numéros renvoient aux points détaillés plus bas.',
      googleLabel: 'Dans Google',
      ariaLabel: (desc) => `Croquis d'une page web avec les numéros des points. ${desc}.`,
      zoneFormat: (name, numbers) => `${name} : ${numbers.join(', ')}`,
      zoneJoin: ' ; ',
      zones: {
        tab: "l'onglet",
        address: "la barre d'adresse",
        headings: 'les titres de la page',
        speed: 'la vitesse',
        images: 'les images',
        controls: 'les liens et formulaires',
        phone: 'le téléphone',
        footer: 'le bas de page',
        google: 'le résultat Google',
      },
    },
    actions: {
      print: 'Enregistrer en PDF',
      copy: 'Copier le lien',
      anotherSite: 'Analyser un autre site',
      copiedDemo: 'Lien copié.',
      copiedLive: "Lien copié. L'analyse sera refaite à son ouverture.",
      copyFailed: (link) => `Copie impossible. Voici le lien : ${link}`,
    },
    wait: {
      titlePrefix: 'Analyse de ',
      sent: 'Adresse envoyée',
      runningPrefix: 'Analyse en cours depuis ',
      report: 'Rapport',
      serverWork: [
        "Ouvrir votre page d'accueil, comme un visiteur",
        'Peser les images et les fichiers',
        'Chercher les informations utiles : titre, contact, mentions légales',
        'Calculer la note',
      ],
      timeoutNote: "L'analyse s'arrête d'elle-même au bout de 20 secondes si le site ne répond pas.",
      cancel: 'Annuler',
      initialSeconds: '0 s',
      elapsed: (sec) => `${sec}\u00a0s`,
    },
    error: {
      title: "L'analyse n'a pas abouti",
      fallbackMessage: "Le rapport n'a pas pu être affiché.",
      fallbackNext: 'Réessayez dans quelques minutes.',
      nextStep: {
        INVALID_URL: "Une adresse de site ressemble à ma-boutique.fr. Vérifiez l'orthographe, puis réessayez.",
        BLOCKED_HOST: "Constat n'analyse que les sites ouverts au public, avec un nom comme ma-boutique.fr.",
        FORBIDDEN: "Relancez l'analyse avec le champ ci-dessous.",
        RATE_LIMITED: "Attendez une dizaine de minutes avant de relancer une analyse. En attendant, l'exemple reste disponible.",
        UNREACHABLE: "Ouvrez ce site dans votre navigateur. S'il ne s'affiche pas non plus, prévenez la personne qui le gère.",
        TIMEOUT: 'Le site est peut-être surchargé. Réessayez dans quelques minutes.',
        REFUSED: "Certains sites bloquent les robots, même bien intentionnés. Ce n'est pas un défaut : Constat préfère ne rien noter.",
        HTTP_ERROR: "Vérifiez que l'adresse mène bien à la page d'accueil du site.",
        NOT_HTML: "Donnez l'adresse de la page d'accueil, pas celle d'une image ou d'un document.",
        TOO_MANY_REDIRECTS: 'Le site renvoie sans fin vers une autre adresse. Signalez-le à la personne qui le gère.',
        SERVER_ERROR: 'Réessayez dans quelques minutes.',
        OFFLINE: 'Vérifiez votre connexion internet, puis réessayez.',
      },
      tryLocally: 'Ce site refuse peut-être notre serveur, mais pas votre ordinateur. Si vous avez Node.js 22 ou plus récent, essayez dans un terminal :',
      retry: 'Réessayer',
      formLabel: 'Adresse à analyser',
      submit: 'Analyser',
      seeExample: 'Voir un exemple',
    },
    api: {
      displayFailed: "Le rapport n'a pas pu être affiché.",
      unavailable: 'Constat ne répond pas pour le moment.',
      timeout: "L'analyse a pris trop de temps.",
    },
    main: {
      exampleName: 'exemple',
      waitTitle: (name) => `Analyse de ${name} · Constat`,
      waitAnnounce: (name) => `Analyse de ${name} en cours.`,
      reportTitle: (host) => `Constat de ${host}`,
      errorTitle: 'Analyse impossible · Constat',
      readyNoScore: 'Rapport prêt, sans note.',
      readyScore: (score) => `Rapport prêt. Note : ${score} sur 100.`,
    },
    standalone: {
      skipToContent: 'Aller au contenu',
      madeWith: 'Fait avec ',
      pageTitle: (host) => (host ? `Constat de ${host}` : 'Rapport Constat'),
    },
  },

  en: {
    lang: 'en',
    homePath: '/en/',
    methodPath: '/en/how-it-works',
    exampleQuery: '?example',
    exampleDataPath: '/data/example.en.json',
    status: {
      problem: { label: 'To fix', mark: 'croix' },
      improve: { label: 'To improve', mark: 'barre' },
      unknown: { label: 'Could not check', mark: 'question' },
      ok: { label: 'Good', mark: 'coche' },
    },
    effort: {
      quick: 'Under an hour',
      medium: 'Half a day',
      long: 'More than half a day',
    },
    who: {
      owner: 'You',
      developer: 'Whoever manages your site',
    },
    report: {
      demoTitle: 'Example report.',
      demoBody: " This is a fictional shop: the bakery and its website don't exist. ",
      demoLink: 'Check a real website',
      headingPrefix: 'Report for ',
      analyzedOn: (date) => `Checked on ${date}`,
      preparedBy: (author) => `Prepared by ${author}`,
      resultLabel: 'Result',
      scorePrefix: 'Score: ',
      noScore: 'No score',
      capped: (max) => `Score capped at ${max} out of 100. `,
      whyNoScoreJs: "This page builds its content with JavaScript, which Constat doesn't run, so it sees too little of it. ",
      whyNoScoreOther: 'Too few checks could be verified on this page. ',
      whyNoScoreSuffix: 'Showing a score would be misleading. The checks that did run are still valid.',
      totals: {
        problem: (n) => `${n} to fix`,
        improve: (n) => `${n} to improve`,
        ok: (n) => pluralLocale(n, 'good point', 'good points', 'en'),
        unknown: (n) => `${n} could not be checked`,
      },
      priorities: [
        'Nothing to fix among the checks we ran',
        'The first thing to fix',
        'The first 2 things to fix',
        'The first 3 things to fix',
      ],
      themesTitle: 'Score by topic',
      outOf100: ' out of 100',
      themeUnverifiable: 'Could not check',
      themeNothing: 'Nothing to fix',
      measuresTitle: 'Measurements',
      measures: {
        responseTime: 'Response time',
        pageWeight: 'Measured size',
        filesMeasured: 'Files checked',
        filesOf: (measured, found) => `${measured} of ${found}`,
        redirects: 'Redirects',
        generator: 'Built with',
      },
      truncated: 'Very long page: only the beginning was read.',
      problemTitle: 'What needs work',
      problemEmpty: 'Nothing to flag on the checks we ran.',
      goodTitle: 'What works',
      goodEmpty: 'No passing checks could be confirmed.',
      unknownTitle: "What Constat couldn't check",
      unknownIntro: "These checks don't count for or against your score. Your website may be doing fine here. Ask whoever manages it.",
      legalNote: "Constat checks one page only and doesn't give legal advice. ",
      legalLink: 'How the score is calculated',
    },
    point: {
      found: 'What we found',
      why: 'Why it matters',
      fix: 'How to fix it',
      effort: 'Time needed',
      who: 'Who does it',
      theme: 'Topic',
    },
    sketch: {
      title: 'Where the issues are',
      caption: 'Schematic sketch. Numbers refer to the items detailed below.',
      googleLabel: 'On Google',
      ariaLabel: (desc) => `Sketch of a web page showing issue numbers. ${desc}.`,
      zoneFormat: (name, numbers) => `${name}: ${numbers.join(', ')}`,
      zoneJoin: '; ',
      zones: {
        tab: 'browser tab',
        address: 'address bar',
        headings: 'page headings',
        speed: 'page speed',
        images: 'images',
        controls: 'links and forms',
        phone: 'mobile view',
        footer: 'page footer',
        google: 'Google result',
      },
    },
    actions: {
      print: 'Save as PDF',
      copy: 'Copy link',
      anotherSite: 'Check another site',
      copiedDemo: 'Link copied.',
      copiedLive: 'Link copied. The check will run fresh when opened.',
      copyFailed: (link) => `Could not copy. Here's the link: ${link}`,
    },
    wait: {
      titlePrefix: 'Checking ',
      sent: 'Address sent',
      runningPrefix: 'Checking for ',
      report: 'Report',
      serverWork: [
        'Opening your homepage, just like a visitor',
        'Measuring images and files',
        'Looking for key details: title, contact info, legal notice',
        'Calculating your score',
      ],
      timeoutNote: "The check stops automatically after 20 seconds if the website doesn't respond.",
      cancel: 'Cancel',
      initialSeconds: '0 s',
      elapsed: (sec) => `${sec} s`,
    },
    error: {
      title: "We couldn't check this website",
      fallbackMessage: "The report couldn't be displayed.",
      fallbackNext: 'Try again in a few minutes.',
      nextStep: {
        INVALID_URL: 'A website address looks like my-shop.com. Check the spelling and try again.',
        BLOCKED_HOST: 'Constat only checks public websites with a domain name like my-shop.com.',
        FORBIDDEN: 'Start the check again using the form below.',
        RATE_LIMITED: 'Wait about ten minutes before running another check. In the meantime, you can look at the example report.',
        UNREACHABLE: "Try opening this website in your browser. If it doesn't load there either, let whoever manages it know.",
        TIMEOUT: 'The website may be overloaded right now. Try again in a few minutes.',
        REFUSED: "Some websites block automated tools, even well-behaved ones. That's not a flaw. Constat would rather give no score than a wrong one.",
        HTTP_ERROR: "Check that the address leads to the website's homepage.",
        NOT_HTML: 'Enter your homepage address, not a link to an image or document.',
        TOO_MANY_REDIRECTS: 'The website keeps redirecting in a loop. Let whoever manages it know.',
        SERVER_ERROR: 'Try again in a few minutes.',
        OFFLINE: 'Check your internet connection and try again.',
      },
      tryLocally: 'This website may be turning away our server, but not your computer. If you have Node.js 22 or later, try it from a terminal:',
      retry: 'Try again',
      formLabel: 'Website address',
      submit: 'Check site',
      seeExample: 'See an example',
    },
    api: {
      displayFailed: "The report couldn't be displayed.",
      unavailable: "Constat isn't responding right now.",
      timeout: 'The check took too long.',
    },
    main: {
      exampleName: 'example',
      waitTitle: (name) => `Checking ${name} · Constat`,
      waitAnnounce: (name) => `Checking ${name}.`,
      reportTitle: (host) => `Constat report for ${host}`,
      errorTitle: 'Check failed · Constat',
      readyNoScore: 'Report ready, no score.',
      readyScore: (score) => `Report ready. Score: ${score} out of 100.`,
    },
    standalone: {
      skipToContent: 'Skip to content',
      madeWith: 'Made with ',
      pageTitle: (host) => (host ? `Constat report for ${host}` : 'Constat report'),
    },
  },
};
