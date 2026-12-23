// Recognizes a phone number written in a page, French or international.
// Reads character by character, in one pass: no costly backtracking.

function isDigit(c) {
  return c >= 48 && c <= 57;
}

function isAsciiLetter(c) {
  return (c >= 97 && c <= 122) || (c >= 65 && c <= 90);
}

function isSpaceCode(c) {
  return c === 32 || c === 9 || c === 10 || c === 13 || c === 12 || c === 160 || c === 0x202f;
}

function isPunctSep(c) {
  return c === 46 || c === 45 || c === 47; // . - /
}

function skipIntlSep(text, i, len) {
  while (i < len && isSpaceCode(text.charCodeAt(i))) i++;
  const c = text.charCodeAt(i);
  if (c === 45 || c === 46) {
    i += 1;
    while (i < len && isSpaceCode(text.charCodeAt(i))) i++;
  }
  return i;
}

function skipIntlPrefixZero(text, i, len) {
  i = skipIntlSep(text, i, len);
  if (text.charCodeAt(i) === 40 && text.charCodeAt(i + 1) === 48 && text.charCodeAt(i + 2) === 41) {
    i = skipIntlSep(text, i + 3, len);
  }
  const lead = text.charCodeAt(i);
  return lead >= 49 && lead <= 57 ? i + 1 : -1;
}

/**
 * Reads a separator between two pairs of digits: spaces, or one sign (., -, /) surrounded by spaces.
 * Returns the new index and the code of the sign found (0 if there are only spaces or nothing).
 */
function readPairSep(text, i, len) {
  let pos = i;
  while (pos < len && isSpaceCode(text.charCodeAt(pos))) pos += 1;
  let punct = 0;
  if (pos < len && isPunctSep(text.charCodeAt(pos))) {
    punct = text.charCodeAt(pos);
    pos += 1;
    while (pos < len && isSpaceCode(text.charCodeAt(pos))) pos += 1;
  }
  return { pos, punct };
}

function matchFrenchPhoneAt(text, start, len) {
  if (start > 0) {
    const prev = text.charCodeAt(start - 1);
    if (isDigit(prev) || prev === 43) return false;
  }

  let i = start;
  const c0 = text.charCodeAt(i);

  if (c0 === 48 /* 0 */) {
    const c1 = text.charCodeAt(i + 1);
    if (c1 >= 49 && c1 <= 57) {
      i += 2;
    } else if (c1 === 48) {
      i += 2;
      while (i < len && isSpaceCode(text.charCodeAt(i))) i++;
      if (text.charCodeAt(i) !== 51 || text.charCodeAt(i + 1) !== 51) return false;
      i = skipIntlPrefixZero(text, i + 2, len);
      if (i === -1) return false;
    } else {
      return false;
    }
  } else if (c0 === 43 /* + */) {
    i += 1;
    while (i < len && isSpaceCode(text.charCodeAt(i))) i++;
    if (text.charCodeAt(i) !== 51 || text.charCodeAt(i + 1) !== 51) return false;
    i = skipIntlPrefixZero(text, i + 2, len);
    if (i === -1) return false;
  } else {
    return false;
  }

  // If a punctuation separator (., -, /) is used, it must be the same between the 4 pairs,
  // to rule out dates followed by a time (such as "03/12/2026 14h30").
  let expectedPunct = -1;
  for (let pair = 0; pair < 4; pair++) {
    const sep = readPairSep(text, i, len);
    if (pair === 0) {
      expectedPunct = sep.punct;
    } else if (expectedPunct !== 0 && sep.punct !== expectedPunct) {
      return false;
    } else if (expectedPunct === 0 && sep.punct !== 0) {
      return false;
    }
    i = sep.pos;
    if (i + 1 >= len || !isDigit(text.charCodeAt(i)) || !isDigit(text.charCodeAt(i + 1))) {
      return false;
    }
    i += 2;
  }

  return i >= len || !isDigit(text.charCodeAt(i));
}

/**
 * Detects a French phone number with indexOf("0") and indexOf("+"): strictly O(n).
 */
export function hasFrenchPhone(text) {
  const len = text.length;
  for (const ch of ["0", "+"]) {
    let pos = 0;
    while (pos < len - 8) {
      const idx = text.indexOf(ch, pos);
      if (idx === -1 || idx >= len - 8) break;
      if (matchFrenchPhoneAt(text, idx, len)) return true;
      pos = idx + 1;
    }
  }
  return false;
}

function matchInternationalPhoneAt(text, start, len) {
  if (start > 0) {
    const prev = text.charCodeAt(start - 1);
    if (isDigit(prev) || isAsciiLetter(prev) || prev === 43 || prev === 46) return false;
  }

  let i = start + 1;
  if (i < len && isSpaceCode(text.charCodeAt(i))) i += 1;
  // An international prefix always starts with 1 to 9.
  if (i >= len || text.charCodeAt(i) < 49 || text.charCodeAt(i) > 57) return false;

  let digits = 0;
  let separators = 0;
  let dotCount = 0;
  let parenUsed = false;
  let lastWasPunct = false;
  let lastDigitEnd = i;

  while (i < len && digits <= 16) {
    const c = text.charCodeAt(i);
    if (isDigit(c)) {
      digits += 1;
      lastWasPunct = false;
      lastDigitEnd = i + 1;
      i += 1;
    } else if (isSpaceCode(c)) {
      let j = i;
      while (j < len && isSpaceCode(text.charCodeAt(j))) j += 1;
      if (j < len && (isDigit(text.charCodeAt(j)) || text.charCodeAt(j) === 40 || isPunctSep(text.charCodeAt(j)))) {
        separators += 1;
        i = j;
      } else {
        break;
      }
    } else if (isPunctSep(c)) {
      if (lastWasPunct) break;
      if (c === 46) dotCount += 1;
      separators += 1;
      lastWasPunct = true;
      i += 1;
    } else if (c === 40 && !parenUsed) {
      // A group in parentheses, such as (0) or (555), of 1 to 5 digits.
      let j = i + 1;
      let pDigits = 0;
      while (j < len && isDigit(text.charCodeAt(j)) && pDigits <= 5) {
        pDigits += 1;
        j += 1;
      }
      if (pDigits === 0 || pDigits > 5 || j >= len || text.charCodeAt(j) !== 41) break;
      parenUsed = true;
      digits += pDigits;
      separators += 1;
      lastWasPunct = false;
      lastDigitEnd = j + 1;
      i = j + 1;
    } else {
      break;
    }
  }

  const maxDigits = parenUsed ? 16 : 15;
  const minDigits = separators > 0 ? 8 : 9;
  if (digits < minDigits || digits > maxDigits) return false;
  // Rules out decimal numbers such as "+123456.78" (a single dot as separator).
  if (dotCount === 1 && separators === 1) return false;

  if (lastDigitEnd < len) {
    const next = text.charCodeAt(lastDigitEnd);
    if (isDigit(next) || isAsciiLetter(next) || next === 37 || next === 36 || next === 163 || next === 0x20ac) {
      return false;
    }
  }
  return true;
}

/**
 * Detects a visible international phone number (such as "+44 20 7946 0958") in O(n).
 */
export function hasInternationalPhone(text) {
  const len = text.length;
  let pos = 0;
  while (pos < len - 8) {
    const idx = text.indexOf("+", pos);
    if (idx === -1 || idx >= len - 8) break;
    if (matchInternationalPhoneAt(text, idx, len)) return true;
    pos = idx + 1;
  }
  return false;
}

export function hasPhone(text) {
  return hasFrenchPhone(text) || hasInternationalPhone(text);
}
