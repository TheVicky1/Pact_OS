import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rebalanceEnvelopes } from '../src/lib/finance/envelope-rebalancer.js';

describe('envelope-rebalancer', () => {
  it('rebalances deficits using priority order by default', () => {
    const plan = rebalanceEnvelopes([
      { id: 'groceries', allocatedCents: 5000, spentCents: 6500 }, // deficit 1500
      { id: 'dining', allocatedCents: 3000, spentCents: 2000, priority: 2 }, // surplus 1000
      { id: 'entertainment', allocatedCents: 2000, spentCents: 1000, priority: 1 }, // surplus 1000
    ]);

    assert.equal(plan.totalMovedCents, 1500);
    assert.equal(plan.uncoveredDeficitCents, 0);
    assert.deepEqual(plan.transfers, [
      { fromEnvelopeId: 'entertainment', toEnvelopeId: 'groceries', amountCents: 1000 },
      { fromEnvelopeId: 'dining', toEnvelopeId: 'groceries', amountCents: 500 },
    ]);
  });

  it('rebalances proportionally using largest-remainder integer division with zero drift', () => {
    const plan = rebalanceEnvelopes(
      [
        { id: 'rent', allocatedCents: 1000, spentCents: 1100 }, // deficit 100
        { id: 'a', allocatedCents: 100, spentCents: 0 }, // surplus 100
        { id: 'b', allocatedCents: 100, spentCents: 0 }, // surplus 100
        { id: 'c', allocatedCents: 100, spentCents: 0 }, // surplus 100
      ],
      'proportional',
    );

    assert.equal(plan.totalMovedCents, 100);
    assert.equal(plan.uncoveredDeficitCents, 0);
    const sum = plan.transfers.reduce((acc, t) => acc + t.amountCents, 0);
    assert.equal(sum, 100);
  });

  it('reports uncoveredDeficitCents when total surplus is insufficient', () => {
    const plan = rebalanceEnvelopes([
      { id: 'medical', allocatedCents: 1000, spentCents: 2500 },
      { id: 'misc', allocatedCents: 500, spentCents: 0 },
    ]);

    assert.equal(plan.totalMovedCents, 500);
    assert.equal(plan.uncoveredDeficitCents, 1000);
  });

  it('throws on invalid envelope inputs', () => {
    assert.throws(
      () => rebalanceEnvelopes([{ id: '', allocatedCents: 100, spentCents: 0 }]),
      TypeError,
    );
    assert.throws(
      () =>
        rebalanceEnvelopes([
          { id: 'a', allocatedCents: 100, spentCents: 0 },
          { id: 'a', allocatedCents: 200, spentCents: 0 },
        ]),
      RangeError,
    );
    assert.throws(
      () => rebalanceEnvelopes([{ id: 'a', allocatedCents: 10.5, spentCents: 0 }]),
      RangeError,
    );
  });
});
