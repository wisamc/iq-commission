/**
 * Commission Engine Unit Tests
 * Covers all calculation rules from the spec.
 */

import {
  computeNcv,
  lookupMarginTierRate,
  lookupQuarterlyMultiplier,
  lookupAnnualBonusPct,
  computeCommission,
  computeTrueUp,
  computeCancellationClawback,
  computeBadDebtClawback,
  computeAnnualBonus,
  computeCollectionPct,
  computeQuarterlyAttainment,
  computeMilestonePostCollection,
  DEFAULT_PLAN,
  type CommissionPlanConfig,
} from '../lib/commission-engine';

// ─── NCV ──────────────────────────────────────────────────────────────────────

describe('computeNcv', () => {
  it('subtracts pass-through and taxes from contract value', () => {
    expect(computeNcv(1_000_000, 200_000, 50_000)).toBe(750_000);
  });

  it('handles zero pass-through and taxes', () => {
    expect(computeNcv(500_000, 0, 0)).toBe(500_000);
  });

  it('returns 0 when pass-through exceeds contract value (NCV cannot be negative)', () => {
    expect(computeNcv(100_000, 150_000, 0)).toBe(0);
  });

  it('handles only taxes', () => {
    expect(computeNcv(1_000_000, 0, 100_000)).toBe(900_000);
  });
});

// ─── Margin Tier Rate Lookup ──────────────────────────────────────────────────

describe('lookupMarginTierRate — default plan', () => {
  const tiers = DEFAULT_PLAN.marginTiers;

  it('returns 0% for GM < 15%', () => {
    expect(lookupMarginTierRate(0.10, tiers)).toBe(0);
    expect(lookupMarginTierRate(0.14999, tiers)).toBe(0);
  });

  it('returns 1.5% for GM 15%–19.99%', () => {
    expect(lookupMarginTierRate(0.15, tiers)).toBe(0.015);
    expect(lookupMarginTierRate(0.19, tiers)).toBe(0.015);
    expect(lookupMarginTierRate(0.1999, tiers)).toBe(0.015);
  });

  it('returns 2.0% for GM 20%–24.99%', () => {
    expect(lookupMarginTierRate(0.20, tiers)).toBe(0.02);
    expect(lookupMarginTierRate(0.24, tiers)).toBe(0.02);
    expect(lookupMarginTierRate(0.2499, tiers)).toBe(0.02);
  });

  it('returns 2.5% for GM 25%–29.99%', () => {
    expect(lookupMarginTierRate(0.25, tiers)).toBe(0.025);
    expect(lookupMarginTierRate(0.299, tiers)).toBe(0.025);
  });

  it('returns 3.0% for GM >= 30%', () => {
    expect(lookupMarginTierRate(0.30, tiers)).toBe(0.03);
    expect(lookupMarginTierRate(0.50, tiers)).toBe(0.03);
    expect(lookupMarginTierRate(1.00, tiers)).toBe(0.03);
  });

  it('returns 0 at exactly 0%', () => {
    expect(lookupMarginTierRate(0, tiers)).toBe(0);
  });
});

describe('lookupMarginTierRate — custom tiers', () => {
  const customTiers = [
    { minGmPct: 0, maxGmPct: 0.20, rate: 0 },
    { minGmPct: 0.20, maxGmPct: null, rate: 0.04 },
  ];

  it('uses custom tiers correctly', () => {
    expect(lookupMarginTierRate(0.15, customTiers)).toBe(0);
    expect(lookupMarginTierRate(0.20, customTiers)).toBe(0.04);
    expect(lookupMarginTierRate(0.50, customTiers)).toBe(0.04);
  });
});

// ─── Quarterly Accelerator ────────────────────────────────────────────────────

describe('lookupQuarterlyMultiplier — default plan', () => {
  const acc = DEFAULT_PLAN.quarterlyAccelerators;

  it('returns 1.0x for attainment < 90%', () => {
    expect(lookupQuarterlyMultiplier(0.00, acc)).toBe(1.0);
    expect(lookupQuarterlyMultiplier(0.50, acc)).toBe(1.0);
    expect(lookupQuarterlyMultiplier(0.8999, acc)).toBe(1.0);
  });

  it('returns 1.1x for attainment 90%–99%', () => {
    expect(lookupQuarterlyMultiplier(0.90, acc)).toBe(1.1);
    expect(lookupQuarterlyMultiplier(0.95, acc)).toBe(1.1);
    expect(lookupQuarterlyMultiplier(0.9999, acc)).toBe(1.1);
  });

  it('returns 1.25x for attainment 100%–119%', () => {
    expect(lookupQuarterlyMultiplier(1.00, acc)).toBe(1.25);
    expect(lookupQuarterlyMultiplier(1.10, acc)).toBe(1.25);
    expect(lookupQuarterlyMultiplier(1.1999, acc)).toBe(1.25);
  });

  it('returns 1.5x for attainment >= 120%', () => {
    expect(lookupQuarterlyMultiplier(1.20, acc)).toBe(1.5);
    expect(lookupQuarterlyMultiplier(2.00, acc)).toBe(1.5);
  });
});

// ─── Annual Bonus ─────────────────────────────────────────────────────────────

describe('lookupAnnualBonusPct — default plan', () => {
  const bonuses = DEFAULT_PLAN.annualBonuses;

  it('returns 0 for attainment < 100%', () => {
    expect(lookupAnnualBonusPct(0.99, bonuses)).toBe(0);
    expect(lookupAnnualBonusPct(0.50, bonuses)).toBe(0);
  });

  it('returns 5% for attainment 100%–109%', () => {
    expect(lookupAnnualBonusPct(1.00, bonuses)).toBe(0.05);
    expect(lookupAnnualBonusPct(1.09, bonuses)).toBe(0.05);
  });

  it('returns 10% for attainment 110%–124%', () => {
    expect(lookupAnnualBonusPct(1.10, bonuses)).toBe(0.10);
    expect(lookupAnnualBonusPct(1.24, bonuses)).toBe(0.10);
  });

  it('returns 15% for attainment >= 125%', () => {
    expect(lookupAnnualBonusPct(1.25, bonuses)).toBe(0.15);
    expect(lookupAnnualBonusPct(2.00, bonuses)).toBe(0.15);
  });
});

// ─── Full Commission Computation ──────────────────────────────────────────────

describe('computeCommission', () => {
  const deal = {
    contractValue: 1_000_000,
    passThrough: 200_000,
    taxes: 50_000,
    bidGmPct: 0.25,  // 25% → rate 2.5%
  };

  it('computes NCV, rate, base commission correctly', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 1.0, 0);
    expect(result.ncv).toBe(750_000);
    expect(result.rate).toBe(0.025);
    expect(result.baseCommission).toBe(18_750);
  });

  it('applies quarterly multiplier at 100% attainment (1.25x)', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 1.0, 0);
    expect(result.quarterlyMultiplier).toBe(1.25);
    expect(result.totalCommission).toBe(23_437.5);
  });

  it('splits into upfront (20%) and post-collection (80%)', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 1.0, 0);
    expect(result.upfrontAmount).toBe(4_687.5);
    expect(result.postCollTotal).toBe(18_750);
  });

  it('computes post-collection payable at 50% collection', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 1.0, 0.5);
    expect(result.postCollPayableToDate).toBe(9_375);
    expect(result.totalPayableToDate).toBe(14_062.5);
  });

  it('computes post-collection payable at 100% collection', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 1.0, 1.0);
    expect(result.postCollPayableToDate).toBe(18_750);
    expect(result.totalPayableToDate).toBe(23_437.5);
  });

  it('returns zero commission when GM below minimum tier (< 15%)', () => {
    const lowMarginDeal = { ...deal, bidGmPct: 0.12 };
    const result = computeCommission(lowMarginDeal, DEFAULT_PLAN, 1.0, 1.0);
    expect(result.rate).toBe(0);
    expect(result.totalCommission).toBe(0);
    expect(result.upfrontAmount).toBe(0);
  });

  it('applies accelerator correctly at 85% attainment (1.0x)', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 0.85, 0);
    expect(result.quarterlyMultiplier).toBe(1.0);
    expect(result.totalCommission).toBe(18_750); // base commission unchanged
  });

  it('applies accelerator correctly at 95% attainment (1.1x)', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 0.95, 0);
    expect(result.quarterlyMultiplier).toBe(1.1);
    expect(result.totalCommission).toBe(20_625);
  });

  it('applies accelerator correctly at 120% attainment (1.5x)', () => {
    const result = computeCommission(deal, DEFAULT_PLAN, 1.20, 0);
    expect(result.quarterlyMultiplier).toBe(1.5);
    expect(result.totalCommission).toBe(28_125);
  });

  it('uses final GM% when useGmPct = final', () => {
    const dealWithFinal = { ...deal, finalGmPct: 0.18 };  // drops to 1.5% rate
    const result = computeCommission(dealWithFinal, DEFAULT_PLAN, 1.0, 0, 'final');
    expect(result.rate).toBe(0.015);
    expect(result.gmPctUsed).toBe(0.18);
  });

  it('clamps collectionPct to [0, 1]', () => {
    const r1 = computeCommission(deal, DEFAULT_PLAN, 1.0, -0.5);
    expect(r1.postCollPayableToDate).toBe(0);

    const r2 = computeCommission(deal, DEFAULT_PLAN, 1.0, 1.5);
    expect(r2.postCollPayableToDate).toBe(r2.postCollTotal);
  });
});

// ─── Milestone-Based Collection ───────────────────────────────────────────────

describe('computeMilestonePostCollection', () => {
  it('releases post-coll commission based on paid milestones', () => {
    const milestones = [
      { releasesPct: 0.30, isPaid: true },
      { releasesPct: 0.40, isPaid: false },
      { releasesPct: 0.30, isPaid: false },
    ];
    expect(computeMilestonePostCollection(milestones, 10_000)).toBe(3_000);
  });

  it('releases 100% when all milestones paid', () => {
    const milestones = [
      { releasesPct: 0.50, isPaid: true },
      { releasesPct: 0.50, isPaid: true },
    ];
    expect(computeMilestonePostCollection(milestones, 10_000)).toBe(10_000);
  });

  it('returns 0 when no milestones paid', () => {
    const milestones = [{ releasesPct: 1.0, isPaid: false }];
    expect(computeMilestonePostCollection(milestones, 10_000)).toBe(0);
  });
});

// ─── True-Up ─────────────────────────────────────────────────────────────────

describe('computeTrueUp', () => {
  it('computes negative adjustment when final GM drops to lower tier', () => {
    const originalCalc = {
      snapshotNcv: 750_000,
      snapshotRate: 0.025,  // was 25% GM → 2.5%
      baseCommission: 18_750,
      quarterlyMultiplier: 1.25,
      totalCommission: 23_437.5,
    };

    // Final GM = 18% → rate drops to 1.5%
    const result = computeTrueUp(originalCalc, 0.18, DEFAULT_PLAN);
    expect(result.newRate).toBe(0.015);
    expect(result.newTotalCommission).toBe(round2(750_000 * 0.015 * 1.25));
    expect(result.adjustmentAmount).toBeLessThan(0);  // clawback needed
  });

  it('computes zero adjustment when GM tier unchanged', () => {
    const originalCalc = {
      snapshotNcv: 750_000,
      snapshotRate: 0.025,
      baseCommission: 18_750,
      quarterlyMultiplier: 1.0,
      totalCommission: 18_750,
    };
    // finalGmPct 27% is same 25%-30% tier → same rate 2.5%
    const result = computeTrueUp(originalCalc, 0.27, DEFAULT_PLAN);
    expect(result.adjustmentAmount).toBe(0);
  });

  it('computes positive adjustment if final GM is higher tier (upward adjustment)', () => {
    const originalCalc = {
      snapshotNcv: 500_000,
      snapshotRate: 0.015,  // was 15%–19.99% tier
      baseCommission: 7_500,
      quarterlyMultiplier: 1.0,
      totalCommission: 7_500,
    };
    // Final GM improves to 22% → rate is 2.0%
    const result = computeTrueUp(originalCalc, 0.22, DEFAULT_PLAN);
    expect(result.newRate).toBe(0.02);
    expect(result.adjustmentAmount).toBeGreaterThan(0);
  });
});

// ─── Cancellation Clawback ────────────────────────────────────────────────────

describe('computeCancellationClawback', () => {
  it('claws back full upfront when deal cancelled with 0 collection', () => {
    // Upfront paid: 4687.50, post-coll paid: 0, collection: 0%
    const clawback = computeCancellationClawback(4_687.5, 0, 0, 18_750);
    expect(clawback).toBe(4_687.5);
  });

  it('claws back upfront + any overpaid post-coll', () => {
    // Upfront paid: 4687.50, post-coll paid: 9375 (at 50% collection)
    // But deal cancelled at 0% collection — so all post-coll is also overpaid
    const clawback = computeCancellationClawback(4_687.5, 9_375, 0, 18_750);
    expect(clawback).toBe(14_062.5);
  });

  it('does not claw back legitimately earned post-coll commission', () => {
    // Deal cancelled after 50% collected, and 50% post-coll already paid
    const clawback = computeCancellationClawback(4_687.5, 9_375, 0.5, 18_750);
    // Legitimate post-coll = 18750 * 0.5 = 9375, which was paid = no overpayment
    // But upfront is still clawed back
    expect(clawback).toBe(4_687.5);
  });
});

// ─── Bad Debt Clawback ────────────────────────────────────────────────────────

describe('computeBadDebtClawback', () => {
  it('computes commission amount to claw back on write-off', () => {
    // Deal had rate 2.5%, multiplier 1.25, 80% post-collection
    // Write-off: 100,000
    const clawback = computeBadDebtClawback(100_000, 0.025, 1.25, 0.80);
    // = 100000 * 0.025 * 1.25 * 0.80 = 2500
    expect(clawback).toBe(2_500);
  });
});

// ─── Annual Bonus ─────────────────────────────────────────────────────────────

describe('computeAnnualBonus', () => {
  it('computes 5% bonus at 100% attainment', () => {
    const result = computeAnnualBonus(100_000, 1.00, DEFAULT_PLAN.annualBonuses);
    expect(result.bonusPct).toBe(0.05);
    expect(result.bonusAmount).toBe(5_000);
  });

  it('computes 10% bonus at 115% attainment', () => {
    const result = computeAnnualBonus(100_000, 1.15, DEFAULT_PLAN.annualBonuses);
    expect(result.bonusPct).toBe(0.10);
    expect(result.bonusAmount).toBe(10_000);
  });

  it('computes 15% bonus at 130% attainment', () => {
    const result = computeAnnualBonus(100_000, 1.30, DEFAULT_PLAN.annualBonuses);
    expect(result.bonusPct).toBe(0.15);
    expect(result.bonusAmount).toBe(15_000);
  });

  it('returns 0 bonus below 100% attainment', () => {
    const result = computeAnnualBonus(100_000, 0.95, DEFAULT_PLAN.annualBonuses);
    expect(result.bonusPct).toBe(0);
    expect(result.bonusAmount).toBe(0);
  });
});

// ─── Collection % ────────────────────────────────────────────────────────────

describe('computeCollectionPct', () => {
  it('returns fraction of contract collected', () => {
    expect(computeCollectionPct(500_000, 1_000_000)).toBe(0.5);
  });

  it('caps at 1.0 even if overpaid', () => {
    expect(computeCollectionPct(1_200_000, 1_000_000)).toBe(1.0);
  });

  it('returns 0 for zero contract value', () => {
    expect(computeCollectionPct(0, 0)).toBe(0);
  });
});

// ─── Attainment ───────────────────────────────────────────────────────────────

describe('computeQuarterlyAttainment', () => {
  it('computes attainment fraction', () => {
    expect(computeQuarterlyAttainment(1_050_000, 1_000_000)).toBe(1.05);
  });

  it('returns 0 for zero target', () => {
    expect(computeQuarterlyAttainment(500_000, 0)).toBe(0);
  });
});

// ─── End-to-End Scenario Tests ────────────────────────────────────────────────

describe('End-to-end: Deal with partial collection and accelerator', () => {
  /**
   * Deal: QAR 2,000,000 contract, QAR 400,000 pass-through, QAR 0 taxes
   * GM: 28% (rate: 2.5%)
   * Rep attainment: 105% (1.25x accelerator)
   * Collection: 60%
   */
  it('produces correct full result', () => {
    const deal = {
      contractValue: 2_000_000,
      passThrough: 400_000,
      taxes: 0,
      bidGmPct: 0.28,
    };
    const result = computeCommission(deal, DEFAULT_PLAN, 1.05, 0.60);

    expect(result.ncv).toBe(1_600_000);
    expect(result.rate).toBe(0.025);
    expect(result.baseCommission).toBe(40_000);
    expect(result.quarterlyMultiplier).toBe(1.25);
    expect(result.totalCommission).toBe(50_000);
    expect(result.upfrontAmount).toBe(10_000);
    expect(result.postCollTotal).toBe(40_000);
    expect(result.postCollPayableToDate).toBe(24_000);
    expect(result.totalPayableToDate).toBe(34_000);
  });
});

describe('End-to-end: Margin deterioration true-up', () => {
  /**
   * Deal bid at 26% GM (2.5%), finalised at 18% GM (1.5%).
   * The rep was overpaid — needs clawback.
   */
  it('detects tier change and creates negative adjustment', () => {
    const deal = {
      contractValue: 1_000_000,
      passThrough: 100_000,
      taxes: 0,
      bidGmPct: 0.26,
    };
    // At 100% attainment the multiplier is 1.25x per default plan (100%-119.99% bracket)
    const original = computeCommission(deal, DEFAULT_PLAN, 1.0, 0);
    expect(original.totalCommission).toBe(28_125); // 900k * 2.5% * 1.25x

    const trueUp = computeTrueUp(
      {
        snapshotNcv: original.ncv,
        snapshotRate: original.rate,
        baseCommission: original.baseCommission,
        quarterlyMultiplier: original.quarterlyMultiplier,
        totalCommission: original.totalCommission,
      },
      0.18, // final GM% drops to 18%
      DEFAULT_PLAN
    );

    expect(trueUp.newRate).toBe(0.015);
    expect(trueUp.newTotalCommission).toBe(16_875); // 900k * 1.5% * 1.25x
    expect(trueUp.adjustmentAmount).toBe(-11_250);   // need to claw back 11,250
  });
});

// Helper to match internal usage
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
