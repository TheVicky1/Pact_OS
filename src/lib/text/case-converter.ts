const ACRONYM_BOUNDARY = new RegExp('(\\p{Lu}+)(\\p{Lu}\\p{Ll})', 'gu');
const CAMEL_BOUNDARY = new RegExp('([\\p{Ll}\\p{N}])(\\p{Lu})', 'gu');
const SEPARATORS = /[\s_-]+/;

export function splitWords(input: string): string[] {
  if (typeof input !== 'string') {
    throw new TypeError('Input must be a string');
  }
  return input
    .replace(ACRONYM_BOUNDARY, '$1 $2')
    .replace(CAMEL_BOUNDARY, '$1 $2')
    .split(SEPARATORS)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function toCamelCase(input: string): string {
  return splitWords(input)
    .map((word, index) => (index === 0 ? word : capitalize(word)))
    .join('');
}

export function toPascalCase(input: string): string {
  return splitWords(input).map(capitalize).join('');
}

export function toSnakeCase(input: string): string {
  return splitWords(input).join('_');
}

export function toKebabCase(input: string): string {
  return splitWords(input).join('-');
}
