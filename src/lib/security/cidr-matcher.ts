const IPV4_OCTET_PATTERN = /^(?:0|[1-9][0-9]{0,2})$/;
const CIDR_PREFIX_PATTERN = /^(?:0|[1-9][0-9]?)$/;

/**
 * Parses a strict dotted-quad IPv4 address into an unsigned 32-bit integer.
 * Rejects whitespace, leading zeros (e.g. "01"), and octets outside [0, 255].
 */
export function parseIpv4ToUint32(ip: string): number {
  if (typeof ip !== 'string') {
    throw new TypeError('ip must be a string');
  }

  const parts = ip.split('.');
  if (parts.length !== 4) {
    throw new RangeError(`Invalid IPv4 address: "${ip}"`);
  }

  let result = 0;
  for (const part of parts) {
    if (!IPV4_OCTET_PATTERN.test(part)) {
      throw new RangeError(`Invalid IPv4 address: "${ip}"`);
    }
    const octet = Number(part);
    if (octet > 255) {
      throw new RangeError(`Invalid IPv4 address: "${ip}"`);
    }
    result = ((result << 8) | octet) >>> 0;
  }

  return result;
}

/**
 * Checks whether an IPv4 address falls within the given IPv4 CIDR block.
 */
export function isIpInCidr(ip: string, cidr: string): boolean {
  if (typeof ip !== 'string') {
    throw new TypeError('ip must be a string');
  }
  if (typeof cidr !== 'string') {
    throw new TypeError('cidr must be a string');
  }

  const ipValue = parseIpv4ToUint32(ip);

  const slashIndex = cidr.indexOf('/');
  if (slashIndex === -1 || cidr.indexOf('/', slashIndex + 1) !== -1) {
    throw new RangeError(`Invalid CIDR notation: "${cidr}"`);
  }

  const networkPart = cidr.slice(0, slashIndex);
  const prefixPart = cidr.slice(slashIndex + 1);

  const networkValue = parseIpv4ToUint32(networkPart);
  if (!CIDR_PREFIX_PATTERN.test(prefixPart)) {
    throw new RangeError(`Invalid CIDR prefix length: "${cidr}"`);
  }

  const prefix = Number(prefixPart);
  if (prefix > 32) {
    throw new RangeError(`Invalid CIDR prefix length: "${cidr}"`);
  }

  if (prefix === 0) {
    return true;
  }
  if (prefix === 32) {
    return ipValue === networkValue;
  }

  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  return ((ipValue & mask) >>> 0) === ((networkValue & mask) >>> 0);
}

/**
 * Checks whether an IPv4 address matches any CIDR block in the provided list.
 */
export function isIpInAnyCidr(ip: string, cidrs: readonly string[]): boolean {
  parseIpv4ToUint32(ip);
  if (!Array.isArray(cidrs)) {
    throw new TypeError('cidrs must be an array of CIDR strings');
  }
  return cidrs.some((cidr) => isIpInCidr(ip, cidr));
}
