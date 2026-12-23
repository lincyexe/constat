// Starting point: the address of the page decides what is shown.
//   /                    the home page (already in index.html)
//   /?site=example.com   runs the analysis
//   /?exemple            shows the sample report
// In English: /en/, /en/?site=example.com, /en/?example
// Every screen has its own address, so the Back button works without extra code.
import { texts } from './dom.js';
import { actionBar } from './actions.js';
import { fetchExample, fetchReport } from './api.js';
import { errorView } from './error.js';
import { shortAddress } from './format.js';
import { reportView } from './report.js';
import { waitView } from './wait.js';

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

// Replaces the screen, tells screen readers and moves the focus to the title.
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
