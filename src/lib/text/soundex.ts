/**
 * American Soundex Phonetic Encoding
 *
 * Encodes words by pronunciation so that names, habit titles, and tags that
 * sound alike (e.g. "Robert" / "Rupert") map to the same 4-character code.
 *
 * @module lib/text/soundex
 */

const CODES: Record<string, string> = {
  B: '1', F: '1', P: '1', V: '1',
  C: '2', G: '2', J: '2', K: '2', Q: '2', S: '2', X: '2', Z: '2',
  D: '3', T: '3',
  L: '4',
  M: '5', N: '5',
  R: '6',
};

/**
 * Computes the American Soundex code of a word.
 *
 * Non-letters are ignored and accents are stripped ("Müller" → "M460").
 * H and W do not separate letters with the same code, while vowels (and Y) do.
 *
 * @param text Word to encode
 * @returns 4-character code such as "R163", or "" if the input has no letters
 */
export function computeSoundexCode(text: string): string {
  const letters = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');

  if (letters.length === 0) {
    return '';
  }

  let code = letters[0];
  let prev = CODES[letters[0]] ?? '';

  for (let i = 1; i < letters.length && code.length < 4; i++) {
    const letter = letters[i];
    const digit = CODES[letter];

    if (digit) {
      if (digit !== prev) {
        code += digit;
      }
      prev = digit;
    } else if (letter !== 'H' && letter !== 'W') {
      prev = '';
    }
  }

  return code.padEnd(4, '0');
}

/**
 * Checks whether two words share the same Soundex code.
 *
 * @param wordA First word
 * @param wordB Second word
 * @returns true if both words contain letters and have the same code
 */
export function arePhoneticallySimilar(wordA: string, wordB: string): boolean {
  const codeA = computeSoundexCode(wordA);
  return codeA !== '' && codeA === computeSoundexCode(wordB);
}
