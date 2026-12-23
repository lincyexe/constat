// GitHub Actions helpers: escaping of workflow commands,
// safe writing to GITHUB_OUTPUT (random delimiter) and a summary capped at 1 MB.

import crypto from "node:crypto";
import fs from "node:fs";
import { stripTerminalEscapesKeepNewlines } from "./sanitize.js";

export const MAX_SUMMARY_BYTES = 1024 * 1024;

/**
 * Escapes the data of a GitHub workflow command (`::error::...`).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeWorkflowData(value) {
  return stripTerminalEscapesKeepNewlines(value)
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A");
}

/**
 * Escapes a property of a GitHub workflow command (`title=...`).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeWorkflowProperty(value) {
  return escapeWorkflowData(value)
    .replace(/:/g, "%3A")
    .replace(/,/g, "%2C");
}

/**
 * Formats a GitHub Actions annotation (`::error` or `::warning`) on a single safe line.
 * @param {"error" | "warning" | "notice"} level
 * @param {string} title
 * @param {string} message
 * @returns {string}
 */
export function formatAnnotation(level, title, message) {
  const safeLevel = level === "error" || level === "warning" ? level : "notice";
  const safeTitle = escapeWorkflowProperty(title);
  const safeMessage = escapeWorkflowData(message);
  return `::${safeLevel} title=${safeTitle}::${safeMessage}`;
}

/**
 * Creates a random delimiter that doesn't appear in the given value.
 * @param {string} value
 * @returns {string}
 */
export function createRandomDelimiter(value) {
  let delimiter;
  do {
    delimiter = `ghadelimiter_${crypto.randomBytes(16).toString("hex")}`;
  } while (value.includes(delimiter));
  return delimiter;
}

/**
 * Writes an output to GITHUB_OUTPUT.
 * Uses a random delimiter as soon as the value may contain a line break.
 * @param {string} filePath
 * @param {string} name
 * @param {string} value
 * @param {{ forceDelimiter?: boolean }} [options]
 */
export function writeGithubOutput(filePath, name, value, options = {}) {
  const safeName = String(name).replace(/[\r\n=<]/g, "");
  const text = String(value ?? "");
  const needsDelimiter = Boolean(options.forceDelimiter) || /[\r\n]/.test(text);

  if (!needsDelimiter) {
    fs.appendFileSync(filePath, `${safeName}=${text}\n`, "utf8");
    return;
  }

  const delimiter = createRandomDelimiter(text);
  fs.appendFileSync(filePath, `${safeName}<<${delimiter}\n${text}\n${delimiter}\n`, "utf8");
}

/**
 * Truncates a UTF-8 string to at most `maxBytes` bytes without splitting a multi-byte character.
 * @param {string} text
 * @param {number} maxBytes
 * @returns {string}
 */
export function truncateUtf8(text, maxBytes) {
  if (maxBytes <= 0) return "";
  const buf = Buffer.from(text, "utf8");
  if (buf.byteLength <= maxBytes) return text;

  let end = maxBytes;
  // Steps back while pointing at a UTF-8 continuation byte (10xxxxxx).
  while (end > 0 && (buf[end] & 0xc0) === 0x80) {
    end -= 1;
  }
  return buf.subarray(0, end).toString("utf8");
}

/**
 * Appends Markdown to GITHUB_STEP_SUMMARY, keeping the whole file under 1 MB.
 * @param {string} filePath
 * @param {string} markdown
 * @param {number} [maxBytes]
 * @returns {{ truncated: boolean, bytesWritten: number }}
 */
export function writeStepSummary(filePath, markdown, maxBytes = MAX_SUMMARY_BYTES) {
  let existingBytes = 0;
  try {
    existingBytes = fs.statSync(filePath).size;
  } catch {
    existingBytes = 0;
  }

  const remaining = Math.max(0, maxBytes - existingBytes);
  if (remaining === 0) {
    return { truncated: true, bytesWritten: 0 };
  }

  const normalized = markdown.endsWith("\n") ? markdown : `${markdown}\n`;
  const rawBytes = Buffer.byteLength(normalized, "utf8");
  if (rawBytes <= remaining) {
    fs.appendFileSync(filePath, normalized, "utf8");
    return { truncated: false, bytesWritten: rawBytes };
  }

  const notice = "\n\n_(Summary truncated to stay within the 1 MB GitHub Actions limit.)_\n";
  const noticeBytes = Buffer.byteLength(notice, "utf8");
  const contentBudget = Math.max(0, remaining - noticeBytes);
  const clipped =
    contentBudget > 0
      ? `${truncateUtf8(normalized, contentBudget)}${notice}`
      : truncateUtf8(normalized, remaining);

  fs.appendFileSync(filePath, clipped, "utf8");
  return { truncated: true, bytesWritten: Buffer.byteLength(clipped, "utf8") };
}
