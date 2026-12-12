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

// Matches every numeric form String(finiteNumber) can emit (including
// exponent notation such as "1e+21" / "1e-7"), so serialized numbers
// parse back as numbers instead of strings. The alternatives are disjoint
// so a non-numeric suffix cannot trigger quadratic backtracking.
const NUMERIC_RE = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function decodeDoubleQuoted(inner: string): string {
  let out = '';
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch !== '\\' || i + 1 >= inner.length) {
      out += ch;
      continue;
    }
    const next = inner[i + 1];
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === '"') out += '"';
    else if (next === '\\') out += '\\';
    else out += ch + next;
    i += 1;
  }
  return out;
}

function decodeSingleQuoted(inner: string): string {
  let out = '';
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    const next = inner[i + 1];
    if (next === undefined) {
      out += ch;
    } else if (ch === "'" && next === "'") {
      out += "'";
      i += 1;
    } else if (ch === '\\' && (next === "'" || next === '\\')) {
      out += next;
      i += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function parseScalar(raw: string): FrontmatterValue {
  const value = raw.trim();

  if (
    (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) ||
    (value.length >= 2 && value.startsWith("'") && value.endsWith("'"))
  ) {
    const quote = value[0];
    const inner = value.slice(1, -1);
    // Single left-to-right pass: chained replaces mis-decode "\\n"
    // (escaped backslash + "n") as "\" + newline.
    return quote === '"' ? decodeDoubleQuoted(inner) : decodeSingleQuoted(inner);
  }

  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }

  if (value !== '' && NUMERIC_RE.test(value)) {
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
    NUMERIC_RE.test(value) ||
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

    // Define an own data property: a plain assignment for "__proto__"
    // would invoke the inherited setter and drop the parsed value.
    Object.defineProperty(data, key, {
      value: parseScalar(rawValue),
      enumerable: true,
      writable: true,
      configurable: true,
    });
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

  // Capture entries once: an enumerable getter must not return a different
  // value during serialization than the one that was validated.
  const entries = Object.entries(data);

  for (const [key, value] of entries) {
    if (typeof key !== 'string' || key.trim() === '') {
      throw new TypeError('data keys must be non-empty strings');
    }
    // Keys that cannot survive a serialize/parse round-trip (a colon
    // splits key/value, a newline or leading "#" corrupts the block,
    // padding is trimmed on parse) must be rejected, not emitted.
    if (
      key !== key.trim() ||
      key.startsWith('#') ||
      key.includes(':') ||
      key.includes('\n') ||
      key.includes('\r')
    ) {
      throw new TypeError(`Invalid frontmatter key "${key}"`);
    }
    if (!isFrontmatterValue(value)) {
      throw new TypeError(`Invalid frontmatter value for key "${key}"`);
    }
  }

  const lines: string[] = ['---'];
  for (const [key, value] of entries) {
    lines.push(`${key}: ${serializeScalar(value)}`);
  }
  lines.push('---');

  return `${lines.join('\n')}\n${content}`;
}
