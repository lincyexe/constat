// Mise en forme des adresses, des nombres et des dates, dans la langue de la page.
import { currentLang } from './dom.js';
import { formatBytesLocale, formatDateLocale, formatSecondsLocale } from './textes.js';

// Pour les titres : sans https://, et coupée si elle est interminable.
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
