const NON_DECOMPOSING_LATIN_MAP: Record<string, string> = {
  ø: 'o',
  Ø: 'O',
  ß: 'ss',
  ẞ: 'SS',
  æ: 'ae',
  Æ: 'AE',
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  œ: 'oe',
  Œ: 'OE',
};

const NON_DECOMPOSING_REGEX = /[øØßẞæÆłŁđĐœŒ]/g;

export function stripDiacritics(input: string): string {
  if (typeof input !== 'string') {
    throw new TypeError('input must be a string');
  }

  return input
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(NON_DECOMPOSING_REGEX, (ch) => NON_DECOMPOSING_LATIN_MAP[ch] ?? ch);
}

export function normalizeForSearch(input: string): string {
  if (typeof input !== 'string') {
    throw new TypeError('input must be a string');
  }

  return stripDiacritics(input).trim().replace(/\s+/g, ' ').toLowerCase();
}

export function matchesAccentInsensitive(text: string, query: string): boolean {
  if (typeof text !== 'string') {
    throw new TypeError('text must be a string');
  }
  if (typeof query !== 'string') {
    throw new TypeError('query must be a string');
  }

  const normalizedQuery = normalizeForSearch(query);
  if (normalizedQuery.length === 0) {
    return true;
  }

  return normalizeForSearch(text).includes(normalizedQuery);
}
