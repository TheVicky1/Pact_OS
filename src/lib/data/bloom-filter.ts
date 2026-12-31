function fnv1a32(input: string, seed: number): number {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function mix32(value: number): number {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

const SHIFT_32 = BigInt(32);

/**
 * Compact probabilistic Bloom Filter backed by a Uint8Array bitset.
 * Uses double hashing with zero external dependencies.
 */
export class BloomFilter {
  private readonly bits: Uint8Array;
  private readonly _bitCount: number;
  private readonly _bitCountBig: bigint;
  private readonly _hashCount: number;

  constructor(bitCount: number, hashCount: number) {
    if (!Number.isSafeInteger(bitCount) || bitCount < 1) {
      throw new RangeError('bitCount must be a positive safe integer');
    }
    if (!Number.isSafeInteger(hashCount) || hashCount < 1) {
      throw new RangeError('hashCount must be a positive safe integer');
    }
    this._bitCount = bitCount;
    this._bitCountBig = BigInt(bitCount);
    this._hashCount = hashCount;
    this.bits = new Uint8Array(Math.ceil(bitCount / 8));
  }

  static createOptimal(expectedItems: number, falsePositiveRate: number): BloomFilter {
    if (!Number.isSafeInteger(expectedItems) || expectedItems < 1) {
      throw new RangeError('expectedItems must be a positive safe integer');
    }
    if (!Number.isFinite(falsePositiveRate) || falsePositiveRate <= 0 || falsePositiveRate >= 1) {
      throw new RangeError('falsePositiveRate must be a finite number strictly between 0 and 1');
    }

    const ln2 = Math.LN2;
    const rawBits = Math.ceil((-expectedItems * Math.log(falsePositiveRate)) / (ln2 * ln2));
    const bitCount = Math.max(1, rawBits);
    const hashCount = Math.max(1, Math.round((bitCount / expectedItems) * ln2));
    return new BloomFilter(bitCount, hashCount);
  }

  get bitCount(): number {
    return this._bitCount;
  }

  get hashCount(): number {
    return this._hashCount;
  }

  add(item: string): void {
    if (typeof item !== 'string') {
      throw new TypeError('item must be a string');
    }
    const { h1, h2 } = this.computeHashes(item);
    for (let i = 0; i < this._hashCount; i += 1) {
      const bitIndex = this.probeIndex(h1, h2, i);
      this.bits[Math.floor(bitIndex / 8)] |= 1 << (bitIndex % 8);
    }
  }

  mightContain(item: string): boolean {
    if (typeof item !== 'string') {
      throw new TypeError('item must be a string');
    }
    const { h1, h2 } = this.computeHashes(item);
    for (let i = 0; i < this._hashCount; i += 1) {
      const bitIndex = this.probeIndex(h1, h2, i);
      if ((this.bits[Math.floor(bitIndex / 8)] & (1 << (bitIndex % 8))) === 0) {
        return false;
      }
    }
    return true;
  }

  clear(): void {
    this.bits.fill(0);
  }

  private probeIndex(h1: bigint, h2: bigint, i: number): number {
    const combined = (h1 << SHIFT_32) | h2;
    return Number((combined + BigInt(i) * h2) % this._bitCountBig);
  }

  private computeHashes(item: string): { h1: bigint; h2: bigint } {
    const h1 = BigInt(fnv1a32(item, 0));
    // Keep h2 odd/non-zero so repeated probes step across the bitset evenly.
    const h2 = BigInt((mix32(fnv1a32(item, 0x9e3779b9)) | 1) >>> 0);
    return { h1, h2 };
  }
}
