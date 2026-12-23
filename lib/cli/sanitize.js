// Cleaning and escaping of texts that come from the analyzed website
// (terminal, Markdown, HTML/XML, shell commands and delimited blocks for agents).

// Terminal control sequences: OSC, DCS/SOS/PM/APC, CSI (7 and 8 bits) and simple ESC.
const OSC_RE = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\|$)|\u009d[^\u0007\u009c]*(?:\u0007|\u009c|$)/g;
const ST_SEQ_RE = /\u001b[PX^_][^\u001b]*(?:\u001b\\|$)|[\u0090\u0098\u009e\u009f][^\u009c]*(?:\u009c|$)/g;
const CSI_RE = /(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]/g;
const ESC_TWO_RE = /\u001b[@-Z\\-_]/g;
const BIDI_RE = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const WHITESPACE_CONTROL_RE = /[\r\n\t]+/g;
const ANSI_SGR_RE = /\u001b\[[0-9;]*m/g;

/**
 * Removes all ANSI/OSC sequences, control characters and bidirectional marks.
 * Turns line breaks and tabs into a single space.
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
 * Removes ANSI/OSC sequences and control characters but keeps \r and \n
 * (used before encoding GitHub workflow commands).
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
 * Escapes a text from the website so that it is safe in Markdown and in a GitHub comment:
 * - removes terminal sequences and line breaks
 * - escapes HTML (&, <, >)
 * - neutralizes @ mentions and # references (HTML entities)
 * - escapes Markdown and table syntax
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
 * Escapes a text for an XML/SVG attribute or node.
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
 * Builds a Markdown fence (such as ~~~~) strictly longer than any run
 * of the same character in `text`, so that the content can't close the block.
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
 * Protects a string so it can be passed between single quotes in a POSIX shell.
 * @param {unknown} value
 * @returns {string}
 */
export function shellQuote(value) {
  const clean = cleanTerminalText(value);
  return `'${clean.replace(/'/g, "'\\''")}'`;
}

/**
 * Removes SGR color codes, to measure the visible width in a terminal.
 * @param {string} text
 * @returns {string}
 */
export function stripAnsi(text) {
  return String(text).replace(ANSI_SGR_RE, "");
}
