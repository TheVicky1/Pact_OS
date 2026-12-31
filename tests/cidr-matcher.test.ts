import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isIpInAnyCidr,
  isIpInCidr,
  parseIpv4ToUint32,
} from '../src/lib/security/cidr-matcher.js';

describe('cidr-matcher', () => {
  it('parses valid IPv4 addresses into unsigned 32-bit integers', () => {
    assert.equal(parseIpv4ToUint32('0.0.0.0'), 0);
    assert.equal(parseIpv4ToUint32('127.0.0.1'), 0x7f000001);
    assert.equal(parseIpv4ToUint32('192.168.1.10'), 0xc0a8010a);
    assert.equal(parseIpv4ToUint32('255.255.255.255'), 0xffffffff);
  });

  it('throws TypeError for non-string inputs', () => {
    assert.throws(() => parseIpv4ToUint32(123 as unknown as string), TypeError);
    assert.throws(() => isIpInCidr(null as unknown as string, '10.0.0.0/8'), TypeError);
    assert.throws(() => isIpInCidr('10.0.0.1', undefined as unknown as string), TypeError);
  });

  it('rejects malformed IPv4 addresses and invalid CIDR blocks', () => {
    for (const badIp of [
      '',
      '10.0.0',
      '10.0.0.1.2',
      '256.0.0.1',
      '10.00.0.1',
      '01.0.0.1',
      ' 10.0.0.1',
      '10.0.0.1 ',
      '10.0.0.-1',
      'a.b.c.d',
    ]) {
      assert.throws(() => parseIpv4ToUint32(badIp), RangeError, `expected RangeError for ${badIp}`);
    }

    for (const badCidr of [
      '10.0.0.0',
      '10.0.0.0/',
      '10.0.0.0/33',
      '10.0.0.0/-1',
      '10.0.0.0/08',
      '10.0.0.0/8/1',
      '10.0.0.0/ 8',
      '999.0.0.0/8',
    ]) {
      assert.throws(() => isIpInCidr('10.0.0.1', badCidr), RangeError, `expected RangeError for ${badCidr}`);
    }
  });

  it('matches IPv4 addresses against /0, /32, and standard subnet masks', () => {
    assert.equal(isIpInCidr('0.0.0.0', '10.0.0.0/0'), true);
    assert.equal(isIpInCidr('255.255.255.255', '0.0.0.0/0'), true);

    assert.equal(isIpInCidr('192.168.1.42', '192.168.1.42/32'), true);
    assert.equal(isIpInCidr('192.168.1.43', '192.168.1.42/32'), false);

    assert.equal(isIpInCidr('10.255.255.254', '10.0.0.0/8'), true);
    assert.equal(isIpInCidr('11.0.0.1', '10.0.0.0/8'), false);

    assert.equal(isIpInCidr('192.168.1.255', '192.168.1.0/24'), true);
    assert.equal(isIpInCidr('192.168.2.0', '192.168.1.0/24'), false);

    // Non-zero host bits in CIDR should still mask properly
    assert.equal(isIpInCidr('192.168.1.5', '192.168.1.200/24'), true);
  });

  it('matches against allowlist arrays in isIpInAnyCidr', () => {
    const allowlist = ['10.0.0.0/8', '192.168.1.0/24', '203.0.113.7/32'];
    assert.equal(isIpInAnyCidr('10.1.2.3', allowlist), true);
    assert.equal(isIpInAnyCidr('203.0.113.7', allowlist), true);
    assert.equal(isIpInAnyCidr('198.51.100.5', allowlist), false);
    assert.equal(isIpInAnyCidr('10.1.2.3', []), false);
    assert.throws(() => isIpInAnyCidr('bad-ip', []), RangeError);
  });
});
