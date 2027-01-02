/**
 * Pure, zero-dependency Content Security Policy (CSP) header builder.
 * Invalid input throws a RangeError instead of being silently rewritten.
 */

const DIRECTIVE_NAMES = [
  'default-src',
  'script-src',
  'style-src',
  'img-src',
  'connect-src',
  'font-src',
  'frame-ancestors',
  'object-src',
  'base-uri',
] as const;

type CspDirectiveName = (typeof DIRECTIVE_NAMES)[number];

export type CspDirectives = Partial<Record<CspDirectiveName, readonly string[]>> & {
  upgradeInsecureRequests?: boolean;
};

const ALLOWED_KEYS: ReadonlySet<string> = new Set([...DIRECTIVE_NAMES, 'upgradeInsecureRequests']);

/** Base64 or base64url characters with optional padding (CSP `base64-value`). */
const NONCE_PATTERN = /^[A-Za-z0-9+/_-]+={0,2}$/;

/**
 * A single source expression is printable ASCII with no spaces. `;` would start
 * a new directive and `,` a new policy, so both are excluded as well.
 */
const SOURCE_PATTERN = /^[\x21-\x2B\x2D-\x3A\x3C-\x7E]+$/;

/** Formats a raw nonce as a CSP source expression: `'nonce-<value>'`. */
export function formatCspNonce(nonce: string): string {
  if (typeof nonce !== 'string' || !NONCE_PATTERN.test(nonce)) {
    throw new RangeError('CSP nonce must be a non-empty base64 or base64url string');
  }
  return `'nonce-${nonce}'`;
}

function formatDirective(name: CspDirectiveName, sources: readonly string[]): string {
  if (!Array.isArray(sources)) {
    throw new RangeError(`CSP directive "${name}" must be an array of strings`);
  }

  for (const source of sources) {
    if (typeof source !== 'string' || !SOURCE_PATTERN.test(source)) {
      throw new RangeError(`Invalid source value in CSP directive "${name}"`);
    }
  }

  // A Set keeps first-seen order. An empty list is emitted as the bare
  // directive name, which browsers treat like 'none' (fails closed).
  return [name, ...new Set(sources)].join(' ');
}

/**
 * Builds a `; ` delimited CSP header value. Directives keep the object's
 * insertion order; `upgrade-insecure-requests` is always last.
 */
export function buildCspHeader(directives: CspDirectives): string {
  const unknownKey = Object.keys(directives).find((key) => !ALLOWED_KEYS.has(key));
  if (unknownKey !== undefined) {
    throw new RangeError(`Unknown CSP directive: ${JSON.stringify(unknownKey)}`);
  }

  const parts: string[] = [];

  for (const key of Object.keys(directives) as (keyof CspDirectives)[]) {
    if (key === 'upgradeInsecureRequests') continue;
    const sources = directives[key];
    if (sources !== undefined) {
      parts.push(formatDirective(key, sources));
    }
  }

  if (directives.upgradeInsecureRequests === true) {
    parts.push('upgrade-insecure-requests');
  }

  return parts.join('; ');
}
