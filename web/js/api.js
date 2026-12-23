// Requests a report. On failure, always throws a ReportError with a message that can be shown.
import { currentLang, texts } from './dom.js';

const MAX_WAIT = 30_000; // the API stops at 20 s, so we leave a little margin

export class ReportError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export async function fetchReport(site, cancelSignal) {
  const signal = AbortSignal.any([cancelSignal, AbortSignal.timeout(MAX_WAIT)]);
  const answer = await getJson(`/api/audit?url=${encodeURIComponent(site)}&lang=${currentLang()}`, signal);
  if (answer && typeof answer === 'object') {
    if (answer.ok && answer.report && typeof answer.report === 'object') return answer.report;
    if (answer.error && typeof answer.error === 'object' && answer.error.code) {
      throw new ReportError(answer.error.code, answer.error.message || texts().api.displayFailed);
    }
  }
  throw new ReportError('SERVER_ERROR', texts().api.unavailable);
}

export function fetchExample(cancelSignal) {
  return getJson(texts().exampleDataPath, cancelSignal);
}

async function getJson(url, signal) {
  let response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error; // canceled by the visitor
    if (error.name === 'TimeoutError') {
      throw new ReportError('TIMEOUT', texts().api.timeout);
    }
    throw new ReportError('OFFLINE', texts().api.unavailable);
  }
  try {
    return await response.json();
  } catch {
    throw new ReportError('SERVER_ERROR', texts().api.unavailable);
  }
}
