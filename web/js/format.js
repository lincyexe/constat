// Formatting of addresses, numbers and dates, in the language of the page.
import { currentLang } from './dom.js';
import { formatBytesLocale, formatDateLocale, formatSecondsLocale } from './texts.js';

// For titles: without https://, and shortened if it is endless.
export function shortAddress(address) {
  const text = address.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  return text.length > 60 ? `${text.slice(0, 59)}…` : text;
}

export function formatBytes(bytes) {
  return formatBytesLocale(bytes, currentLang());
}

export function formatSeconds(ms) {
  return formatSecondsLocale(ms, currentLang());
}

export function formatDate(iso) {
  return formatDateLocale(iso, currentLang());
}
