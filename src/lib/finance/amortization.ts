/**
 * Integer-cents loan amortization schedule calculator.
 * Guarantees the final payment reconciles remaining principal to exactly 0 cents.
 */

export interface AmortizationInput {
  principalCents: number;
  annualRatePercent: number;
  termMonths: number;
}

export interface AmortizationEntry {
  month: number;
  paymentCents: number;
  principalCents: number;
  interestCents: number;
  remainingBalanceCents: number;
}

export interface AmortizationSchedule {
  monthlyPaymentCents: number;
  totalPaymentCents: number;
  totalInterestCents: number;
  entries: AmortizationEntry[];
}

function validate(input: AmortizationInput): void {
  if (!Number.isSafeInteger(input.principalCents) || input.principalCents < 1) {
    throw new RangeError('principalCents must be a positive safe integer (>= 1).');
  }
  if (!Number.isSafeInteger(input.termMonths) || input.termMonths < 1) {
    throw new RangeError('termMonths must be a positive integer (>= 1).');
  }
  if (!Number.isFinite(input.annualRatePercent) || input.annualRatePercent < 0) {
    throw new RangeError('annualRatePercent must be a finite non-negative number.');
  }
}

export function buildAmortizationSchedule(input: AmortizationInput): AmortizationSchedule {
  validate(input);

  const { principalCents, termMonths } = input;
  const monthlyRate = input.annualRatePercent / 1200;

  let monthlyPaymentCents: number;
  if (monthlyRate === 0) {
    // Equal principal split; remainder lands in the final payment.
    monthlyPaymentCents = Math.floor(principalCents / termMonths);
  } else {
    const growth = Math.pow(1 + monthlyRate, termMonths);
    monthlyPaymentCents = Math.round((principalCents * monthlyRate * growth) / (growth - 1));
    // Rounding must never let the payment fail to cover the first month's interest.
    monthlyPaymentCents = Math.max(monthlyPaymentCents, Math.round(principalCents * monthlyRate) + 1);
  }

  const entries: AmortizationEntry[] = [];
  let balance = principalCents;
  let totalPaymentCents = 0;
  let totalInterestCents = 0;

  for (let month = 1; month <= termMonths; month++) {
    const interestCents = Math.round(balance * monthlyRate);
    let principalCentsThisMonth = monthlyPaymentCents - interestCents;
    if (month === termMonths || principalCentsThisMonth >= balance) {
      // Clamp so the schedule always reconciles to exactly 0 cents.
      principalCentsThisMonth = balance;
    }
    const paymentCents = principalCentsThisMonth + interestCents;
    balance -= principalCentsThisMonth;

    totalPaymentCents += paymentCents;
    totalInterestCents += interestCents;
    entries.push({
      month,
      paymentCents,
      principalCents: principalCentsThisMonth,
      interestCents,
      remainingBalanceCents: balance,
    });
  }

  return {
    monthlyPaymentCents,
    totalPaymentCents,
    totalInterestCents,
    entries,
  };
}