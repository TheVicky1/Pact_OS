import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeUlidTime,
  decodeUlidTime,
  isValidUlid,
  generateUlid,
} from '../src/lib/data/ulid';

const MAX_TIMESTAMP = 281474976710655; // 2^48 - 1
const ZERO_BYTES = new Uint8Array(10);
const FF_BYTES = new Uint8Array(10).fill(0xff);

describe('ULID Generator & Timestamp Decoder (ulid.ts)', () => {
  describe('encodeUlidTime', () => {
    it('encodes known timestamp vectors', () => {
      assert.strictEqual(encodeUlidTime(0), '0000000000');
      assert.strictEqual(encodeUlidTime(1), '0000000001');
      assert.strictEqual(encodeUlidTime(31), '000000000Z');
      assert.strictEqual(encodeUlidTime(32), '0000000010');
      assert.strictEqual(encodeUlidTime(1469918176382), '01ARYZ6S3Y');
      assert.strictEqual(encodeUlidTime(1700000000000), '01HF7YAT00');
      assert.strictEqual(encodeUlidTime(MAX_TIMESTAMP), '7ZZZZZZZZZ');
    });

    it('always produces a 10-character prefix', () => {
      for (const t of [0, 1, 999, 123456789, 1700000000000, MAX_TIMESTAMP]) {
        assert.strictEqual(encodeUlidTime(t).length, 10);
      }
    });

    it('is monotonically increasing with the timestamp', () => {
      const times = [0, 1, 31, 32, 1000, 1469918176382, 1700000000000, MAX_TIMESTAMP];
      const encoded = times.map(encodeUlidTime);
      assert.deepStrictEqual([...encoded].sort(), encoded);
    });

    it('throws RangeError for timestamps outside [0, 2^48 - 1]', () => {
      assert.throws(() => encodeUlidTime(-1), RangeError);
      assert.throws(() => encodeUlidTime(MAX_TIMESTAMP + 1), RangeError);
      assert.throws(() => encodeUlidTime(Number.MAX_SAFE_INTEGER), RangeError);
    });

    it('throws RangeError for non-integer timestamps', () => {
      assert.throws(() => encodeUlidTime(1.5), RangeError);
      assert.throws(() => encodeUlidTime(-0.5), RangeError);
      assert.throws(() => encodeUlidTime(NaN), RangeError);
      assert.throws(() => encodeUlidTime(Infinity), RangeError);
      assert.throws(() => encodeUlidTime(-Infinity), RangeError);
      assert.throws(
        () => encodeUlidTime('1700000000000' as unknown as number),
        RangeError,
      );
      assert.throws(
        () => encodeUlidTime(undefined as unknown as number),
        RangeError,
      );
      assert.throws(
        () => encodeUlidTime(null as unknown as number),
        RangeError,
      );
    });
  });

  describe('decodeUlidTime', () => {
    it('round-trips encodeUlidTime output', () => {
      const times = [
        0,
        1,
        31,
        32,
        33,
        999,
        123456789,
        1469918176382,
        1700000000000,
        MAX_TIMESTAMP - 1,
        MAX_TIMESTAMP,
      ];
      for (const t of times) {
        const ulid = generateUlid(t, ZERO_BYTES);
        assert.strictEqual(decodeUlidTime(ulid), t);
        assert.strictEqual(ulid.slice(0, 10), encodeUlidTime(t));
      }
    });

    it('decodes known ULID vectors', () => {
      assert.strictEqual(decodeUlidTime('00000000000000000000000000'), 0);
      assert.strictEqual(
        decodeUlidTime('7ZZZZZZZZZZZZZZZZZZZZZZZZZ'),
        MAX_TIMESTAMP,
      );
      assert.strictEqual(
        decodeUlidTime('01ARYZ6S3Y0000000000000000'),
        1469918176382,
      );
      assert.strictEqual(
        decodeUlidTime(encodeUlidTime(1700000000000) + 'ZZZZZZZZZZZZZZZZ'),
        1700000000000,
      );
    });

    it('accepts lowercase ULIDs (case-insensitive, per the ULID spec)', () => {
      const ulid = generateUlid(1469918176382, FF_BYTES);
      assert.strictEqual(decodeUlidTime(ulid.toLowerCase()), 1469918176382);
      assert.strictEqual(decodeUlidTime(ulid), 1469918176382);
    });

    it('throws RangeError for ULIDs that are not 26 characters', () => {
      assert.throws(() => decodeUlidTime(''), RangeError);
      assert.throws(() => decodeUlidTime('0000000000'), RangeError);
      assert.throws(() => decodeUlidTime('0'.repeat(25)), RangeError);
      assert.throws(() => decodeUlidTime('0'.repeat(27)), RangeError);
    });

    it('throws RangeError for characters outside the Crockford alphabet', () => {
      // I, L, O and U are deliberately excluded from the ULID alphabet.
      for (const bad of ['I', 'L', 'O', 'U', '!', '-', ' ', 'i', 'l', 'o', 'u']) {
        const ulid = '01ARYZ6S3Y' + bad + '000000000000000';
        assert.strictEqual(ulid.length, 26);
        assert.throws(() => decodeUlidTime(ulid), RangeError, `char ${bad}`);
      }
    });

    it('throws RangeError when the first character exceeds 7 (48-bit overflow)', () => {
      for (const first of ['8', '9', 'A', 'Z']) {
        assert.throws(
          () => decodeUlidTime(first + '0'.repeat(25)),
          RangeError,
        );
      }
    });

    it('throws RangeError for non-string input', () => {
      assert.throws(
        () => decodeUlidTime(123 as unknown as string),
        RangeError,
      );
      assert.throws(
        () => decodeUlidTime(null as unknown as string),
        RangeError,
      );
      assert.throws(
        () => decodeUlidTime(undefined as unknown as string),
        RangeError,
      );
    });
  });

  describe('isValidUlid', () => {
    it('accepts generated and boundary ULIDs', () => {
      assert.strictEqual(isValidUlid('00000000000000000000000000'), true);
      assert.strictEqual(isValidUlid('7ZZZZZZZZZZZZZZZZZZZZZZZZZ'), true);
      assert.strictEqual(isValidUlid(generateUlid(0, ZERO_BYTES)), true);
      assert.strictEqual(isValidUlid(generateUlid(MAX_TIMESTAMP, FF_BYTES)), true);
      assert.strictEqual(isValidUlid(generateUlid()), true);
    });

    it('is case-insensitive', () => {
      const ulid = generateUlid(1700000000000, FF_BYTES);
      assert.strictEqual(isValidUlid(ulid.toLowerCase()), true);
      assert.strictEqual(isValidUlid(ulid.toUpperCase()), true);
    });

    it('rejects wrong lengths and empty input', () => {
      assert.strictEqual(isValidUlid(''), false);
      assert.strictEqual(isValidUlid('0'.repeat(25)), false);
      assert.strictEqual(isValidUlid('0'.repeat(27)), false);
      assert.strictEqual(isValidUlid('not-a-ulid'), false);
    });

    it('rejects characters outside the Crockford alphabet', () => {
      for (const bad of ['I', 'L', 'O', 'U', '!', '-', ' ', '@']) {
        const ulid = '01ARYZ6S3Y' + bad + '000000000000000';
        assert.strictEqual(isValidUlid(ulid), false, `char ${bad}`);
      }
    });

    it('rejects a first character above 7', () => {
      for (const first of ['8', '9', 'A', 'G', 'Z']) {
        assert.strictEqual(isValidUlid(first + '0'.repeat(25)), false);
      }
      for (const first of ['0', '1', '7']) {
        assert.strictEqual(isValidUlid(first + '0'.repeat(25)), true);
      }
    });

    it('rejects non-string input without throwing', () => {
      assert.strictEqual(isValidUlid(null as unknown as string), false);
      assert.strictEqual(isValidUlid(undefined as unknown as string), false);
      assert.strictEqual(isValidUlid(123 as unknown as string), false);
      assert.strictEqual(isValidUlid({} as unknown as string), false);
    });
  });

  describe('generateUlid randomness encoding', () => {
    it('encodes zero randomness as sixteen 0 characters', () => {
      assert.strictEqual(
        generateUlid(0, ZERO_BYTES),
        '0000000000' + '0000000000000000',
      );
      assert.strictEqual(generateUlid(0, ZERO_BYTES).length, 26);
    });

    it('encodes 0xFF randomness as sixteen Z characters', () => {
      assert.strictEqual(
        generateUlid(MAX_TIMESTAMP, FF_BYTES),
        '7ZZZZZZZZZZZZZZZZZZZZZZZZZ',
      );
    });

    it('encodes arbitrary bytes big-endian', () => {
      const bytes = Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      assert.strictEqual(
        generateUlid(0, bytes),
        '0000000000' + '000G40R40M30E209',
      );
    });

    it('is deterministic for a given timestamp and randomBytes', () => {
      const bytes = Uint8Array.from([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
      assert.strictEqual(
        generateUlid(1700000000000, bytes),
        generateUlid(1700000000000, bytes),
      );
    });

    it('produces lexicographically sortable ULIDs', () => {
      const times = [1700000000000, 1700000000001, 1700000001000, MAX_TIMESTAMP];
      const ulids = times.map((t) => generateUlid(t, ZERO_BYTES));
      assert.deepStrictEqual([...ulids].sort(), ulids);
      for (let i = 1; i < ulids.length; i += 1) {
        assert.ok(ulids[i - 1] < ulids[i]);
      }
    });
  });

  describe('generateUlid defaults', () => {
    it('defaults the timestamp to Date.now()', () => {
      const before = Date.now();
      const ulid = generateUlid(undefined, ZERO_BYTES);
      const after = Date.now();
      const decoded = decodeUlidTime(ulid);
      assert.ok(decoded >= before && decoded <= after);
      assert.strictEqual(ulid.slice(10), '0000000000000000');
    });

    it('fills randomness with crypto.getRandomValues when omitted', () => {
      const before = Date.now();
      const ulid = generateUlid();
      const after = Date.now();
      assert.strictEqual(ulid.length, 26);
      assert.strictEqual(isValidUlid(ulid), true);
      const decoded = decodeUlidTime(ulid);
      assert.ok(decoded >= before && decoded <= after);
    });

    it('uses the supplied timestamp with crypto randomness', () => {
      const ulid = generateUlid(1469918176382);
      assert.strictEqual(ulid.slice(0, 10), '01ARYZ6S3Y');
      assert.strictEqual(isValidUlid(ulid), true);
    });

    it('generates distinct valid ULIDs', () => {
      const ulids = new Set(
        Array.from({ length: 100 }, () => generateUlid(1700000000000)),
      );
      assert.strictEqual(ulids.size, 100);
      for (const ulid of ulids) {
        assert.strictEqual(isValidUlid(ulid), true);
      }
    });
  });

  describe('generateUlid validation', () => {
    it('throws RangeError for invalid timestamps', () => {
      assert.throws(() => generateUlid(-1), RangeError);
      assert.throws(() => generateUlid(MAX_TIMESTAMP + 1), RangeError);
      assert.throws(() => generateUlid(1.5), RangeError);
      assert.throws(() => generateUlid(NaN), RangeError);
      assert.throws(() => generateUlid(Infinity), RangeError);
      assert.throws(
        () => generateUlid(null as unknown as number),
        RangeError,
      );
    });

    it('throws RangeError when randomBytes is not exactly 10 bytes', () => {
      assert.throws(() => generateUlid(0, new Uint8Array(0)), RangeError);
      assert.throws(() => generateUlid(0, new Uint8Array(9)), RangeError);
      assert.throws(() => generateUlid(0, new Uint8Array(11)), RangeError);
      assert.throws(
        () => generateUlid(0, new Uint8Array(16)),
        RangeError,
      );
      assert.throws(
        () => generateUlid(0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as unknown as Uint8Array),
        RangeError,
      );
      assert.throws(
        () => generateUlid(0, null as unknown as Uint8Array),
        RangeError,
      );
    });

    it('does not mutate the supplied randomBytes', () => {
      const bytes = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      const snapshot = [...bytes];
      generateUlid(42, bytes);
      assert.deepStrictEqual([...bytes], snapshot);
    });
  });
});
