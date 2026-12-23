// Demande un rapport. En cas d'échec, lance toujours une ReportError avec un message affichable.
const MAX_WAIT = 30_000; // l'API s'arrête à 20 s, on laisse un peu de marge

export class ReportError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export async function fetchReport(site, cancelSignal) {
  const signal = AbortSignal.any([cancelSignal, AbortSignal.timeout(MAX_WAIT)]);
  const answer = await getJson(`/api/audit?url=${encodeURIComponent(site)}`, signal);
  if (answer.ok) return answer.report;
  throw new ReportError(answer.error.code, answer.error.message);
}

export function fetchExample(cancelSignal) {
  return getJson('/data/exemple.json', cancelSignal);
}

async function getJson(url, signal) {
  try {
    const response = await fetch(url, { signal });
    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw error; // annulé par le visiteur
    if (error.name === 'TimeoutError') {
      throw new ReportError('TIMEOUT', "L'analyse a pris trop de temps.");
    }
    throw new ReportError('OFFLINE', 'Constat ne répond pas pour le moment.');
  }
}
