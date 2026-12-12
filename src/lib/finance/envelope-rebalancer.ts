export interface BudgetEnvelope {
  id: string;
  allocatedCents: number;
  spentCents: number;
  /** Optional priority order (lower number = tapped first when covering deficits). */
  priority?: number;
}

export interface RebalanceTransfer {
  fromEnvelopeId: string;
  toEnvelopeId: string;
  amountCents: number;
}

export interface RebalancePlan {
  transfers: RebalanceTransfer[];
  totalMovedCents: number;
  uncoveredDeficitCents: number;
}

function validateEnvelopes(envelopes: readonly BudgetEnvelope[]): void {
  if (!Array.isArray(envelopes)) {
    throw new TypeError('envelopes must be an array');
  }

  const seenIds = new Set<string>();
  for (const env of envelopes) {
    if (typeof env.id !== 'string' || env.id.trim().length === 0) {
      throw new TypeError('Each envelope must have a non-empty string id');
    }
    if (seenIds.has(env.id)) {
      throw new RangeError(`Duplicate envelope id: "${env.id}"`);
    }
    seenIds.add(env.id);

    if (!Number.isSafeInteger(env.allocatedCents) || env.allocatedCents < 0) {
      throw new RangeError(`Invalid allocatedCents for envelope "${env.id}"`);
    }
    if (!Number.isSafeInteger(env.spentCents) || env.spentCents < 0) {
      throw new RangeError(`Invalid spentCents for envelope "${env.id}"`);
    }
  }
}

export function rebalanceEnvelopes(
  envelopes: readonly BudgetEnvelope[],
  strategy: 'priority' | 'proportional' = 'priority',
): RebalancePlan {
  validateEnvelopes(envelopes);

  const surpluses = envelopes
    .map((env, index) => ({
      id: env.id,
      remaining: Math.max(0, env.allocatedCents - env.spentCents),
      priority: env.priority ?? Number.MAX_SAFE_INTEGER,
      index,
    }))
    .filter((s) => s.remaining > 0);

  const deficits = envelopes
    .map((env) => ({
      id: env.id,
      remaining: Math.max(0, env.spentCents - env.allocatedCents),
    }))
    .filter((d) => d.remaining > 0);

  const totalDeficitCents = deficits.reduce((sum, d) => sum + d.remaining, 0);
  const transfers: RebalanceTransfer[] = [];
  let totalMovedCents = 0;

  if (deficits.length === 0 || surpluses.length === 0) {
    return {
      transfers,
      totalMovedCents: 0,
      uncoveredDeficitCents: totalDeficitCents,
    };
  }

  if (strategy === 'priority') {
    surpluses.sort((a, b) => a.priority - b.priority || a.index - b.index);

    let sIdx = 0;
    for (const deficit of deficits) {
      while (deficit.remaining > 0 && sIdx < surpluses.length) {
        const surplus = surpluses[sIdx];
        const move = Math.min(deficit.remaining, surplus.remaining);
        if (move > 0) {
          transfers.push({
            fromEnvelopeId: surplus.id,
            toEnvelopeId: deficit.id,
            amountCents: move,
          });
          deficit.remaining -= move;
          surplus.remaining -= move;
          totalMovedCents += move;
        }
        if (surplus.remaining === 0) {
          sIdx++;
        }
      }
    }
  } else {
    for (const deficit of deficits) {
      const availableTotal = surpluses.reduce((sum, s) => sum + s.remaining, 0);
      if (availableTotal === 0) break;

      const targetMove = Math.min(deficit.remaining, availableTotal);
      const allocations = surpluses.map((s, idx) => {
        if (s.remaining === 0) {
          return { idx, share: 0, remainder: -1 };
        }
        const numerator = targetMove * s.remaining;
        const share = Math.floor(numerator / availableTotal);
        const remainder = numerator % availableTotal;
        return { idx, share, remainder };
      });

      let assigned = allocations.reduce((sum, a) => sum + a.share, 0);
      let left = targetMove - assigned;

      const byRemainder = [...allocations].sort(
        (a, b) => b.remainder - a.remainder || a.idx - b.idx,
      );

      for (const item of byRemainder) {
        if (left <= 0) break;
        if (surpluses[item.idx].remaining > item.share) {
          item.share += 1;
          left -= 1;
          assigned += 1;
        }
      }

      for (const item of allocations) {
        if (item.share > 0) {
          const surplus = surpluses[item.idx];
          transfers.push({
            fromEnvelopeId: surplus.id,
            toEnvelopeId: deficit.id,
            amountCents: item.share,
          });
          surplus.remaining -= item.share;
          deficit.remaining -= item.share;
          totalMovedCents += item.share;
        }
      }
    }
  }

  return {
    transfers,
    totalMovedCents,
    uncoveredDeficitCents: Math.max(0, totalDeficitCents - totalMovedCents),
  };
}
