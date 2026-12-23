// Mise en forme des nombres et des dates, et libellés communs à tout le rapport.
const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

export const STATUS = {
  problem: { label: 'À corriger', mark: 'croix' },
  improve: { label: 'À améliorer', mark: 'barre' },
  unknown: { label: 'Non vérifiable', mark: 'question' },
  ok: { label: 'Bon', mark: 'coche' },
};

export const EFFORT = {
  rapide: "Moins d'une heure",
  moyen: 'Une demi-journée',
  long: "Plus d'une demi-journée",
};

export const WHO = {
  vous: 'Vous-même',
  prestataire: 'La personne qui gère votre site',
};

// Pour les titres : sans https://, et coupée si elle est interminable.
export function shortAddress(address) {
  const text = address.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  return text.length > 60 ? `${text.slice(0, 59)}…` : text;
}

export function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${number.format(bytes / 1024 / 1024)} Mo`;
  return `${Math.ceil(bytes / 1024)} Ko`;
}

export function formatSeconds(ms) {
  return `${number.format(ms / 1000)} s`;
}

export function formatDate(iso) {
  if (!iso) return '';
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? '' : date.format(parsed);
}

export function plural(count, one, many) {
  return `${count} ${count > 1 ? many : one}`;
}
