export type FrontmatterValue = string | number | boolean;

export interface ParsedFrontmatter {
  data: Record<string, FrontmatterValue>;
  content: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isFrontmatterValue(value: unknown): value is FrontmatterValue {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function stripLineEnding(line: string): string {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function parseScalar(raw: string): FrontmatterValue {
  const value = raw.trim();

  if (
    (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) ||
    (value.length >= 2 && value.startsWith("'") && value.endsWith("'"))
  ) {
    const quote = value[0];
    const inner = value.slice(1, -1);
    if (quote === '"') {
      return inner
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    return inner.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
  }

  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }

  if (value !== '' && /^-?(?:\d+\.?\d*|\d*\.?\d+)$/.test(value)) {
    const num = Number(value);
    if (Number.isFinite(num)) {
      return num;
    }
  }

  return value;
}

function serializeScalar(value: FrontmatterValue): string {
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (typeof value === 'number') {
    return Object.is(value, -0) ? '0' : String(value);
  }

  const needsQuotes =
    value === '' ||
    value !== value.trim() ||
    value === 'true' ||
    value === 'false' ||
    /^-?(?:\d+\.?\d*|\d*\.?\d+)$/.test(value) ||
    value.includes('\n') ||
    value.includes('\r') ||
    value.includes('\t') ||
    value.includes(':') ||
    value.includes('#') ||
    value.startsWith('"') ||
    value.startsWith("'") ||
    value.startsWith('-');

  if (!needsQuotes) {
    return value;
  }

  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
  return `"${escaped}"`;
}

export function parseFrontmatter(markdown: string): ParsedFrontmatter {
  if (typeof markdown !== 'string') {
    throw new TypeError('markdown must be a string');
  }

  const firstLineEnd = markdown.indexOf('\n');
  const firstLineRaw = firstLineEnd === -1 ? markdown : markdown.slice(0, firstLineEnd);
  const firstLine = stripLineEnding(firstLineRaw);

  if (firstLine !== '---') {
    return { data: {}, content: markdown };
  }

  const lines: string[] = [];
  let offset = firstLineEnd === -1 ? markdown.length : firstLineEnd + 1;
  let closingLineEnd = -1;
  let closingLineStart = -1;

  while (offset <= markdown.length) {
    const nextNewline = markdown.indexOf('\n', offset);
    const lineEnd = nextNewline === -1 ? markdown.length : nextNewline;
    const lineRaw = markdown.slice(offset, lineEnd);
    const line = stripLineEnding(lineRaw);

    if (line === '---') {
      closingLineStart = offset;
      closingLineEnd = nextNewline === -1 ? markdown.length : nextNewline + 1;
      break;
    }

    lines.push(line);

    if (nextNewline === -1) {
      break;
    }
    offset = nextNewline + 1;
  }

  if (closingLineEnd === -1) {
    return { data: {}, content: markdown };
  }

  const data: Record<string, FrontmatterValue> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = line.indexOf(':');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    if (key === '') {
      continue;
    }

    const rawValue = line.slice(separatorIndex + 1);
    if (rawValue.trim() === '') {
      continue;
    }

    data[key] = parseScalar(rawValue);
  }

  const content = markdown.slice(closingLineEnd);
  // If the frontmatter was followed by a single separating newline, preserve content as-is after block.
  // Spec examples typically expect content directly after closing delimiter line.
  // No extra trimming.
  void closingLineStart;

  return { data, content };
}

export function serializeFrontmatter(
  data: Readonly<Record<string, FrontmatterValue>>,
  content: string
): string {
  if (!isPlainObject(data)) {
    throw new TypeError('data must be a plain object');
  }
  if (typeof content !== 'string') {
    throw new TypeError('content must be a string');
  }

  for (const [key, value] of Object.entries(data)) {
    if (typeof key !== 'string' || key.trim() === '') {
      throw new TypeError('data keys must be non-empty strings');
    }
    if (!isFrontmatterValue(value)) {
      throw new TypeError(`Invalid frontmatter value for key "${key}"`);
    }
  }

  const lines: string[] = ['---'];
  for (const key of Object.keys(data)) {
    const value = data[key] as FrontmatterValue;
    lines.push(`${key}: ${serializeScalar(value)}`);
  }
  lines.push('---');

  return `${lines.join('\n')}\n${content}`;
}
