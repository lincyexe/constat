// Strict validation of addresses before any network request.
// Pure functions: no network request, no side effect.

const MAX_URL_LENGTH = 2048;
const ALLOWED_PORTS = new Set(["", "80", "443"]);

// Domains and suffixes that are always refused (local networks, reserved names, or Constat itself).
const BLOCKED_HOSTS = [
  "localhost",
  "constat-web.pages.dev",
];

const BLOCKED_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".lan",
  ".home",
  ".corp",
  ".test",
  ".invalid",
  ".example",
  ".onion",
  ".arpa",
  ".constat-web.pages.dev",
];

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;
const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const HOST_PORT_RE = /^[^/:?#]+:\d+(?:[/?#]|$)/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * Tells whether the input already starts with a protocol (http:// or https://).
 * @param {unknown} input
 * @returns {boolean}
 */
export function hasExplicitProtocol(input) {
  if (typeof input !== "string") return false;
  return /^https?:\/\//i.test(input.trim());
}

/**
 * Checks whether a host name (normalized by URL, without a trailing dot) is an IP address.
 * `new URL()` has already normalized decimal, hexadecimal, octal and shortened IPv4 addresses.
 * @param {string} host
 * @returns {boolean}
 */
function isIpAddress(host) {
  if (host.startsWith("[") || host.endsWith("]") || host.includes(":")) {
    return true;
  }
  if (IPV4_RE.test(host)) {
    return true;
  }
  return false;
}

/**
 * Checks whether the host name is one of the forbidden hosts or suffixes.
 * @param {string} host
 * @returns {boolean}
 */
function isBlockedHostname(host) {
  if (!host.includes(".")) return true;
  if (BLOCKED_HOSTS.includes(host)) return true;
  for (const suffix of BLOCKED_SUFFIXES) {
    if (host.endsWith(suffix)) return true;
  }
  return false;
}

/**
 * Checks whether the raw authority contains an '@' (including "https://@example.com").
 * @param {string} candidate
 * @returns {boolean}
 */
function hasRawAuthorityAt(candidate) {
  const afterScheme = candidate.indexOf("://");
  if (afterScheme === -1) return false;
  const rest = candidate.slice(afterScheme + 3);
  const authorityEnd = rest.search(/[/?#]/);
  const authority = authorityEnd === -1 ? rest : rest.slice(0, authorityEnd);
  return authority.includes("@");
}

/**
 * Prepares the input before passing it to `new URL()`.
 * Returns null if its form is obviously invalid.
 * @param {string} trimmed
 * @param {boolean} allowImplicitProtocol
 * @returns {string | null}
 */
function prepareCandidate(trimmed, allowImplicitProtocol) {
  if (trimmed.startsWith("//")) return null;
  if (trimmed.includes("://")) return trimmed;

  // A scheme without "//" (javascript:, data:, mailto:, http:site.com), except host:port.
  if (SCHEME_RE.test(trimmed) && !HOST_PORT_RE.test(trimmed)) {
    return null;
  }

  if (!allowImplicitProtocol) return null;
  return `https://${trimmed}`;
}

/**
 * Validates and normalizes a URL according to the safeguards of the specification.
 * @param {unknown} input
 * @param {{ allowImplicitProtocol?: boolean, stripSearch?: boolean, allowLocal?: boolean }} [options]
 * @returns {{ ok: true, url: string } | { ok: false, code: "INVALID_URL" | "BLOCKED_HOST" }}
 */
export function checkUrl(input, options = {}) {
  const allowImplicitProtocol = options.allowImplicitProtocol ?? true;
  const stripSearch = options.stripSearch ?? false;
  const allowLocal = Boolean(options.allowLocal);

  if (typeof input !== "string") {
    return { ok: false, code: "INVALID_URL" };
  }

  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) {
    return { ok: false, code: "INVALID_URL" };
  }

  if (CONTROL_CHARS_RE.test(trimmed) || /\s/.test(trimmed)) {
    return { ok: false, code: "INVALID_URL" };
  }

  const explicitProtocol = hasExplicitProtocol(trimmed);
  const candidate = prepareCandidate(trimmed, allowImplicitProtocol);
  if (!candidate) {
    return { ok: false, code: "INVALID_URL" };
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, code: "INVALID_URL" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, code: "INVALID_URL" };
  }

  if (parsed.username || parsed.password || hasRawAuthorityAt(candidate)) {
    return { ok: false, code: "INVALID_URL" };
  }

  if (!allowLocal && !ALLOWED_PORTS.has(parsed.port)) {
    return { ok: false, code: "BLOCKED_HOST" };
  }

  const rawHost = parsed.hostname.toLowerCase();
  if (!rawHost) {
    return { ok: false, code: "INVALID_URL" };
  }

  if (!allowLocal && isIpAddress(rawHost)) {
    return { ok: false, code: "BLOCKED_HOST" };
  }

  // Misplaced or empty dots (".site.com", "site..com", "site.com..").
  if (rawHost.startsWith(".") || rawHost.includes("..")) {
    return { ok: false, code: "INVALID_URL" };
  }

  // Removes a trailing DNS dot ("localhost." -> "localhost").
  const host = rawHost.endsWith(".") ? rawHost.slice(0, -1) : rawHost;
  if (!host || host.length > 253) {
    return { ok: false, code: "INVALID_URL" };
  }

  const lastLabel = host.slice(host.lastIndexOf(".") + 1);
  const localOrPrivate =
    isIpAddress(host) || isBlockedHostname(host) || /^\d+$/.test(lastLabel);

  if (!allowLocal && localOrPrivate) {
    return { ok: false, code: "BLOCKED_HOST" };
  }

  // In local mode, without an explicit protocol, a local host or a port other than 443 tries http://.
  if (allowLocal && !explicitProtocol && (localOrPrivate || parsed.port !== "")) {
    try {
      parsed = new URL(`http://${trimmed}`);
    } catch {
      return { ok: false, code: "INVALID_URL" };
    }
  }

  if (rawHost.endsWith(".")) {
    parsed.hostname = host;
  }
  if (stripSearch) {
    parsed.search = "";
  }
  parsed.hash = "";

  const normalized = parsed.href;
  if (normalized.length > MAX_URL_LENGTH) {
    return { ok: false, code: "INVALID_URL" };
  }

  return { ok: true, url: normalized };
}
