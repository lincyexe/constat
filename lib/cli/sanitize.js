// Nettoyage et échappement des textes issus du site analysé
// (terminal, Markdown, HTML/XML, commandes shell et blocs délimités pour agents).

// Séquences de contrôle terminal : OSC, DCS/SOS/PM/APC, CSI (7 et 8 bits) et ESC simples.
const OSC_RE = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\|$)|\u009d[^\u0007\u009c]*(?:\u0007|\u009c|$)/g;
const ST_SEQ_RE = /\u001b[PX^_][^\u001b]*(?:\u001b\\|$)|[\u0090\u0098\u009e\u009f][^\u009c]*(?:\u009c|$)/g;
const CSI_RE = /(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]/g;
const ESC_TWO_RE = /\u001b[@-Z\\-_]/g;
const BIDI_RE = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const WHITESPACE_CONTROL_RE = /[\r\n\t]+/g;
const ANSI_SGR_RE = /\u001b\[[0-9;]*m/g;

/**
 * Supprime toutes les séquences ANSI/OSC, caractères de contrôle et marques bidirectionnelles.
 * Ramène les retours ligne et tabulations à un espace simple.
 * @param {unknown} value
 * @returns {string}
 */
export function cleanTerminalText(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(OSC_RE, "")
    .replace(ST_SEQ_RE, "")
    .replace(CSI_RE, "")
    .replace(ESC_TWO_RE, "")
    .replace(/\u001b/g, "")
    .replace(BIDI_RE, "")
    .replace(WHITESPACE_CONTROL_RE, " ")
    .replace(CONTROL_RE, "")
    .replace(/ {2,}/g, " ")
    .trim();
}

/**
 * Retire les séquences ANSI/OSC et caractères de contrôle tout en gardant \r et \n
 * (utilisé avant l'encodage pour les commandes de workflow GitHub).
 * @param {unknown} value
 * @returns {string}
 */
export function stripTerminalEscapesKeepNewlines(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(OSC_RE, "")
    .replace(ST_SEQ_RE, "")
    .replace(CSI_RE, "")
    .replace(ESC_TWO_RE, "")
    .replace(/\u001b/g, "")
    .replace(BIDI_RE, "")
    .replace(CONTROL_RE, "");
}

/**
 * Échappe un texte issu du site pour un affichage sûr en Markdown et en commentaire de PR GitHub :
 * - nettoie les séquences de terminal et retours ligne
 * - échappe HTML (&, <, >)
 * - neutralise les mentions @ et références # (entités HTML, jamais d'alerte ni de titre)
 * - échappe les caractères de syntaxe Markdown et de tableaux
 * @param {unknown} value
 * @returns {string}
 */
export function escapeMarkdown(value) {
  const clean = cleanTerminalText(value);
  return clean
    .replace(/\\/g, "\\\\")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/@/g, "&#64;")
    .replace(/#/g, "&#35;")
    .replace(/([`*_~[\]()|!])/g, "\\$1");
}

/**
 * Échappe un texte pour un attribut ou nœud XML/SVG.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeXml(value) {
  return cleanTerminalText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Calcule une clôture Markdown (ex. ~~~~) strictement plus longue que toute suite
 * du même caractère dans `text`, rendant impossible la fermeture du bloc depuis le contenu.
 * @param {string} text
 * @param {string} [char]
 * @param {number} [minLen]
 * @returns {string}
 */
export function buildSafeFence(text, char = "~", minLen = 4) {
  const safeChar = char === "`" ? "`" : "~";
  const re = safeChar === "`" ? /`+/g : /~+/g;
  let longest = 0;
  for (const match of String(text).matchAll(re)) {
    if (match[0].length > longest) longest = match[0].length;
  }
  return safeChar.repeat(Math.max(minLen, longest + 1));
}

/**
 * Protège une chaîne pour la passer en argument entre guillemets simples en shell POSIX.
 * @param {unknown} value
 * @returns {string}
 */
export function shellQuote(value) {
  const clean = cleanTerminalText(value);
  return `'${clean.replace(/'/g, "'\\''")}'`;
}

/**
 * Retire les codes couleur SGR pour mesurer la largeur visible dans un terminal.
 * @param {string} text
 * @returns {string}
 */
export function stripAnsi(text) {
  return String(text).replace(ANSI_SGR_RE, "");
}
