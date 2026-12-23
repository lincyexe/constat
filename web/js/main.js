// Point de départ : l'adresse de la page décide de ce qu'on affiche.
//   /                    l'accueil (déjà dans index.html)
//   /?site=exemple.fr    lance l'analyse
//   /?exemple            montre le rapport d'exemple
// En anglais : /en/, /en/?site=example.com, /en/?example
// Chaque écran a sa propre adresse : le bouton Précédent marche sans code en plus.
import { texts } from './dom.js';
import { actionBar } from './actions.js';
import { fetchExample, fetchReport } from './api.js';
import { errorView } from './erreur.js';
import { shortAddress } from './format.js';
import { reportView } from './rapport.js';
import { waitView } from './attente.js';

const result = document.querySelector('#resultat');
const announcer = document.querySelector('#annonce');
const params = new URLSearchParams(location.search);
const site = params.get('site')?.trim();
const { main: t, homePath } = texts();

if (site) run(shortAddress(site), (signal) => fetchReport(site, signal));
else if (params.has('exemple') || params.has('example')) run(t.exampleName, fetchExample);

async function run(name, getReport) {
  document.querySelector('#accueil').remove();
  const controller = new AbortController();
  const wait = waitView(name, () => {
    controller.abort();
    goHome();
  });

  document.title = t.waitTitle(name);
  if (site) show(wait.node, t.waitAnnounce(name));

  try {
    const report = await getReport(controller.signal);
    document.title = t.reportTitle(report.host);
    show(reportView(report, { actions: actionBar }), scoreSentence(report));
  } catch (error) {
    if (error.name === 'AbortError') return;
    if (!error.code) console.error(error);
    document.title = t.errorTitle;
    show(errorView(error, site), error.message);
  } finally {
    wait.stop();
  }
}

// Remplace l'écran, le dit aux lecteurs d'écran et place le focus sur le titre.
function show(view, message) {
  result.replaceChildren(view);
  announcer.textContent = message;
  result.querySelector('h1').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function scoreSentence(report) {
  return report.score === null ? t.readyNoScore : t.readyScore(report.score);
}

function goHome() {
  const cameFromHome = document.referrer === location.origin + homePath;
  if (cameFromHome) history.back();
  else location.replace(homePath);
}
