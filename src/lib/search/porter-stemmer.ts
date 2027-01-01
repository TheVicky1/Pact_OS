const VOWEL = /[aeiouy]/;

const DERIVATIONAL: ReadonlyArray<readonly [string, string]> = [
  ['ational', 'ate'],
  ['tional', 'tion'],
  ['izer', 'ize'],
  ['ness', ''],
  ['ment', ''],
  ['able', ''],
];

function assertString(value: unknown): asserts value is string {
  if (typeof value !== 'string') {
    throw new TypeError('Input must be a string');
  }
}

function stripPlural(word: string): string {
  if (word.endsWith('sses')) return word.slice(0, -2);
  if (word.endsWith('ies')) {
    return word.length > 4 ? `${word.slice(0, -3)}y` : word.slice(0, -1);
  }
  if (/(x|sh|tch)es$/.test(word)) return word.slice(0, -2);
  if (/(ss|us|is)$/.test(word) || !word.endsWith('s')) return word;
  return word.slice(0, -1);
}

function repairStem(stem: string): string {
  if (stem.endsWith('i')) return `${stem.slice(0, -1)}y`;
  if (/(plet|delet|creat|[^aeiou]at|bl|iz)$/.test(stem)) return `${stem}e`;
  if (stem.length > 3 && /([^aeiouylsz])\1$/.test(stem)) return stem.slice(0, -1);
  if (/^([^aeiou]+[aeiou]|[aeiou])[^aeiouwxy]$/.test(stem)) return `${stem}e`;
  return stem;
}

function stripPast(word: string): string {
  if (word.endsWith('eed')) {
    return /[aeiouy][^aeiouy]/.test(word.slice(0, -3)) ? word.slice(0, -1) : word;
  }
  const match = /^(.{2,}?)(ed|ing)$/.exec(word);
  if (!match || !VOWEL.test(match[1])) return word;
  return repairStem(match[1]);
}

export function stemWord(word: string): string {
  assertString(word);
  const normalized = word.trim().toLowerCase();
  if (normalized.length < 3) return normalized;

  const singular = stripPlural(normalized);

  for (const [suffix, replacement] of DERIVATIONAL) {
    const base = singular.slice(0, -suffix.length);
    if (singular.endsWith(suffix) && base.length >= 3) {
      const result = `${base}${replacement}`;
      return suffix === 'ness' && result.endsWith('i')
        ? `${result.slice(0, -1)}y`
        : result;
    }
  }

  return stripPast(singular);
}

export function stemTokens(text: string): string[] {
  assertString(text);
  const plain = text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const words: string[] = plain.match(/[a-z0-9]+/gi) ?? [];
  return [...new Set(words.map(stemWord))];
}
