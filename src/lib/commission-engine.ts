/**
 * IQ Commission Engine — Pure Business Logic
 *
 * All functions are pure (no side effects, no DB access).
 * Inputs/outputs use plain numbers (not Prisma Decimal objects).
 * All percentages stored as fractions: 0.25 = 25%, 1.0 = 100%.
 * All currency in the deal's currency (typically QAR).
 */

// ─── Configuration Types ──────────────────────────────────────────────────────

export interface MarginTierConfig {
  minGmPct: number;   // fraction, e.g. 0.15
  maxGmPct: number | null;  // null = open-ended upper
  rate: number;       // commission rate fraction, e.g. 0.02
}

export interface QuarterlyAcceleratorConfig {
  minAttainment: number;   // fraction, e.g. 0.90
  maxAttainment: number | null;
  multiplier: number;      // e.g. 1.25
}

export interface AnnualBonusConfig {
  minAttainment: number;
  maxAttainment: number | null;
  bonusPct: number;  // fraction applied to total annual earned commission
}

export interface CommissionPlanConfig {
  upfrontPct: number;    // e.g. 0.20
  postCollPct: number;   // e.g. 0.80
  marginTiers: MarginTierConfig[];
  quarterlyAccelerators: QuarterlyAcceleratorConfig[];
  annualBonuses: AnnualBonusConfig[];
}

// ─── Default Plan (seed / fallback) ──────────────────────────────────────────

export const DEFAULT_PLAN: CommissionPlanConfig = {
  upfrontPct: 0.20,
  postCollPct: 0.80,
  marginTiers: [
    { minGmPct: 0.00,  maxGmPct: 0.15,  rate: 0.00 },
    { minGmPct: 0.15,  maxGmPct: 0.20,  rate: 0.015 },
    { minGmPct: 0.20,  maxGmPct: 0.25,  rate: 0.02 },
    { minGmPct: 0.25,  maxGmPct: 0.30,  rate: 0.025 },
    { minGmPct: 0.30,  maxGmPct: null,  rate: 0.03 },
  ],
  quarterlyAccelerators: [
    { minAttainment: 0.00,  maxAttainment: 0.90,  multiplier: 1.0 },
    { minAttainment: 0.90,  maxAttainment: 1.00,  multiplier: 1.1 },
    { minAttainment: 1.00,  maxAttainment: 1.20,  multiplier: 1.25 },
    { minAttainment: 1.20,  maxAttainment: null,  multiplier: 1.5 },
  ],
  annualBonuses: [
    { minAttainment: 1.00,  maxAttainment: 1.10,  bonusPct: 0.05 },
    { minAttainment: 1.10,  maxAttainment: 1.25,  bonusPct: 0.10 },
    { minAttainment: 1.25,  maxAttainment: null,  bonusPct: 0.15 },
  ],
};

// ─── Core Calculation Types ───────────────────────────────────────────────────

export interface DealFinancials {
  contractValue: number;
  passThrough: number;
  taxes: number;
  bidGmPct: number;
  finalGmPct?: number;
}

export interface CommissionResult {
  ncv: number;
  gmPctUsed: number;
  rate: number;              // commission rate applied
  baseCommission: number;    // ncv * rate
  quarterlyMultiplier: number;
  totalCommission: number;   // baseCommission * quarterlyMultiplier
  upfrontAmount: number;
  postCollTotal: number;
  // Dynamic fields based on collection:
  postCollPayableToDate: number;
  totalPayableToDate: number;
}

export interface TrueUpResult {
  originalTotalCommission: number;
  newTotalCommission: number;
  adjustmentAmount: number;   // positive = more owed; negative = clawback needed
  originalRate: number;
  newRate: number;
  newGmPctUsed: number;
}

export interface AnnualBonusResult {
  bonusPct: number;
  bonusAmount: number;
  annualAttainment: number;
}

// ─── Utility Functions ────────────────────────────────────────────────────────

/**
 * Compute Net Commissionable Value.
 * NCV = ContractValue - PassThrough - Taxes
 */
export function computeNcv(
  contractValue: number,
  passThrough: number,
  taxes: number
): number {
  const ncv = contractValue - passThrough - taxes;
  return Math.max(0, ncv);  // NCV cannot be negative
}

/**
 * Look up commission rate from margin tier table.
 * Uses bid GM% until closeout; final GM% after closeout.
 * Returns 0 if gmPct falls below the minimum tier.
 */
export function lookupMarginTierRate(
  gmPct: number,
  tiers: MarginTierConfig[]
): number {
  // Sort descending so we match the highest applicable tier first
  const sorted = [...tiers].sort((a, b) => b.minGmPct - a.minGmPct);
  for (const tier of sorted) {
    if (gmPct >= tier.minGmPct) {
      // Check upper bound (maxGmPct is exclusive — "up to but not including")
      if (tier.maxGmPct === null || gmPct < tier.maxGmPct) {
        return tier.rate;
      }
    }
  }
  return 0;
}

/**
 * Look up quarterly accelerator multiplier.
 * attainmentPct = actual_bookings / quarterly_target (e.g. 1.05 = 105%)
 */
export function lookupQuarterlyMultiplier(
  attainmentPct: number,
  accelerators: QuarterlyAcceleratorConfig[]
): number {
  const sorted = [...accelerators].sort((a, b) => b.minAttainment - a.minAttainment);
  for (const acc of sorted) {
    if (attainmentPct >= acc.minAttainment) {
      if (acc.maxAttainment === null || attainmentPct < acc.maxAttainment) {
        return acc.multiplier;
      }
    }
  }
  return 1.0;  // default: no acceleration
}

/**
 * Look up annual bonus percentage.
 * Returns bonusPct (fraction of total annual earned commissions).
 */
export function lookupAnnualBonusPct(
  annualAttainmentPct: number,
  annualBonuses: AnnualBonusConfig[]
): number {
  const sorted = [...annualBonuses].sort((a, b) => b.minAttainment - a.minAttainment);
  for (const bonus of sorted) {
    if (annualAttainmentPct >= bonus.minAttainment) {
      if (bonus.maxAttainment === null || annualAttainmentPct < bonus.maxAttainment) {
        return bonus.bonusPct;
      }
    }
  }
  return 0;
}

// ─── Main Commission Computation ──────────────────────────────────────────────

/**
 * Compute full commission for a deal.
 *
 * @param financials     Deal financial inputs
 * @param plan           Commission plan config
 * @param quarterlyAttainmentPct  Rep's attainment for the quarter (e.g. 1.05 = 105%)
 * @param collectionPct  Fraction of contract value collected so far (0–1)
 * @param useGmPct       'bid' (default) or 'final' (for true-ups after closeout)
 */
export function computeCommission(
  financials: DealFinancials,
  plan: CommissionPlanConfig,
  quarterlyAttainmentPct: number,
  collectionPct: number,
  useGmPct: 'bid' | 'final' = 'bid'
): CommissionResult {
  const { contractValue, passThrough, taxes, bidGmPct, finalGmPct } = financials;

  const ncv = computeNcv(contractValue, passThrough, taxes);

  const gmPctUsed =
    useGmPct === 'final' && finalGmPct !== undefined ? finalGmPct : bidGmPct;

  const rate = lookupMarginTierRate(gmPctUsed, plan.marginTiers);
  const baseCommission = round2(ncv * rate);

  const quarterlyMultiplier = lookupQuarterlyMultiplier(
    quarterlyAttainmentPct,
    plan.quarterlyAccelerators
  );
  const totalCommission = round2(baseCommission * quarterlyMultiplier);

  const upfrontAmount = round2(totalCommission * plan.upfrontPct);
  const postCollTotal = round2(totalCommission * plan.postCollPct);

  const clampedCollPct = Math.min(Math.max(collectionPct, 0), 1);
  const postCollPayableToDate = round2(postCollTotal * clampedCollPct);
  const totalPayableToDate = round2(upfrontAmount + postCollPayableToDate);

  return {
    ncv,
    gmPctUsed,
    rate,
    baseCommission,
    quarterlyMultiplier,
    totalCommission,
    upfrontAmount,
    postCollTotal,
    postCollPayableToDate,
    totalPayableToDate,
  };
}

/**
 * Compute milestone-based post-collection release.
 * Use instead of pro-rata when paymentScheduleType = MILESTONE.
 *
 * @param milestones  Array of milestones with releasesPct and isPaid
 * @param postCollTotal  Total post-collection commission bucket
 * @returns Amount of post-collection commission payable based on paid milestones
 */
export function computeMilestonePostCollection(
  milestones: Array<{ releasesPct: number; isPaid: boolean }>,
  postCollTotal: number
): number {
  const paidPct = milestones
    .filter((m) => m.isPaid)
    .reduce((sum, m) => sum + m.releasesPct, 0);
  return round2(postCollTotal * Math.min(paidPct, 1));
}

// ─── True-Up (Margin Deterioration) ──────────────────────────────────────────

/**
 * Compute margin deterioration true-up.
 * Called at deal closeout when finalGmPct < bidGmPct.
 *
 * @param originalCalc  The original commission calculation (using bid GM%)
 * @param newGmPct      Final GM% to use for recalculation
 * @param plan          Commission plan
 * @param quarterlyMultiplier  Same multiplier as original (plan version frozen)
 */
export function computeTrueUp(
  originalCalc: {
    snapshotNcv: number;
    snapshotRate: number;
    baseCommission: number;
    quarterlyMultiplier: number;
    totalCommission: number;
  },
  newGmPct: number,
  plan: CommissionPlanConfig
): TrueUpResult {
  const newRate = lookupMarginTierRate(newGmPct, plan.marginTiers);
  const newBaseCommission = round2(originalCalc.snapshotNcv * newRate);
  const newTotalCommission = round2(newBaseCommission * originalCalc.quarterlyMultiplier);
  const adjustmentAmount = round2(newTotalCommission - originalCalc.totalCommission);

  return {
    originalTotalCommission: originalCalc.totalCommission,
    newTotalCommission,
    adjustmentAmount,
    originalRate: originalCalc.snapshotRate,
    newRate,
    newGmPctUsed: newGmPct,
  };
}

// ─── Cancellation Clawback ────────────────────────────────────────────────────

/**
 * Compute clawback amount when a deal is cancelled.
 * If the deal was cancelled before full collection, any upfront already paid
 * must be clawed back. Post-collection not yet released is simply voided.
 *
 * @param upfrontPaid       Upfront amount already disbursed
 * @param postCollPaid      Post-collection amounts already disbursed
 * @param collectionPct     Fraction collected before cancellation
 * @param postCollTotal     Total post-collection bucket
 * @returns Clawback amount (positive number = money owed back)
 */
export function computeCancellationClawback(
  upfrontPaid: number,
  postCollPaid: number,
  collectionPct: number,
  postCollTotal: number
): number {
  // Commission that was legitimately earned (only on collected portion)
  const legitimatePostColl = round2(postCollTotal * collectionPct);
  const overpaidPostColl = Math.max(0, postCollPaid - legitimatePostColl);

  // Upfront was predicated on the full deal completing — if deal cancelled,
  // upfront is fully clawed back (simplest, most common policy).
  // Alternative: only claw back upfront pro-rated to uncollected portion.
  const clawback = round2(upfrontPaid + overpaidPostColl);
  return clawback;
}

/**
 * Compute bad-debt adjustment.
 * If a payment is written off, any commission already paid on that amount
 * must be clawed back.



// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Round to 2 decimal places (currency). */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Round to 4 decimal places (rates). */
export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Compute quarterly attainment percentage.
 */
export function computeQuarterlyAttainment(
  actualBookings: number,
  quarterlyTarget: number
): number {
  if (quarterlyTarget <= 0) return 0;
  return actualBookings / quarterlyTarget;
}

/**
 * Compute annual attainment.
 */
export function computeAnnualAttainment(
  actualBookings: number,
  annualTarget: number
): number {
  if (annualTarget <= 0) return 0;
  return actualBookings / annualTarget;
}

/**
 * Compute annual bonus amount.
 */
export function computeAnnualBonus(
  totalAnnualEarnedCommissions: number,
  annualAttainmentPct: number,
  annualBonuses: AnnualBonusConfig[]
): AnnualBonusResult {
  const bonusPct = lookupAnnualBonusPct(annualAttainmentPct, annualBonuses);
  const bonusAmount = round2(totalAnnualEarnedCommissions * bonusPct);
  return { bonusPct, bonusAmount, annualAttainment: annualAttainmentPct };
}

/**
 * Compute collection percentage.
 */
export function computeCollectionPct(
  totalCollected: number,
  contractValue: number
): number {
  if (contractValue <= 0) return 0;
  return Math.min(totalCollected / contractValue, 1);
}

/**
 * Compute bad-debt clawback.
 */
export function computeBadDebtClawback(
  writeOffAmount: number,
  commissionRate: number,
  quarterlyMultiplier: number,
  postCollPct: number
): number {
  return round2(writeOffAmount * commissionRate * quarterlyMultiplier * postCollPct);
}

/**
 * Compute remaining post-collection commission not yet paid.
 */
export function computeRemainingPostColl(
  postCollPayableToDate: number,
  postCollAlreadyPaid: number
): number {
  return Math.max(0, round2(postCollPayableToDate - postCollAlreadyPaid));
}

/** Format as percentage string. */
export function fmtPct(fraction: number, decimals = 1): string {
  return `${(fraction * 100).toFixed(decimals)}%`;
}

// ─── API-compatible Wrapper ───────────────────────────────────────────────────
// Named differently from the pure `computeCommission` to avoid conflicts.

export interface ApiCommissionInput {
  ncv?: number;
  contractValue?: number;
  passThrough?: number;
  taxes?: number;
  bidGmPct: number;
  finalGmPct?: number;
  quarterlyAttainmentPct: number;
  collectionPct?: number;
  useGmPct?: 'bid' | 'final';
  plan: {
    upfrontPct: number;
    postCollPct: number;
    tiers: Array<{ minGmPct: number; maxGmPct: number | null; rate: number }>;
    accelerators: Array<{ minAttainment: number; maxAttainment: number | null; multiplier: number }>;
    annualBonuses: Array<{ minAttainment: number; maxAttainment: number | null; bonusPct: number }>;
  };
}

export interface ApiCommissionResult {
  ncv: number;
  gmPctUsed: number;
  tierRate: number;
  baseCommission: number;
  acceleratorMultiplier: number;
  totalCommission: number;
  upfrontAmount: number;
  postCollAmount: number;
  postCollPayableToDate: number;
  totalPayableToDate: number;
}

/**
 * API-facing commission calculator. Used by API routes when dealing with
 * a plan object that uses `.tiers` and `.accelerators` relation names.
 * Returns field names that match DB columns (tierRate, postCollAmount, etc.).
 */
export function computeCommissionForDeal(input: ApiCommissionInput): ApiCommissionResult {
  const { plan, bidGmPct, finalGmPct, quarterlyAttainmentPct, useGmPct = 'bid' } = input;

  const resolvedNcv =
    input.ncv !== undefined
      ? input.ncv
      : computeNcv(input.contractValue ?? 0, input.passThrough ?? 0, input.taxes ?? 0);

  const collectionPct = input.collectionPct ?? 0;

  const planConfig: CommissionPlanConfig = {
    upfrontPct: plan.upfrontPct,
    postCollPct: plan.postCollPct,
    marginTiers: plan.tiers.map((t) => ({
      minGmPct: t.minGmPct,
      maxGmPct: t.maxGmPct,
      rate: t.rate,
    })),
    quarterlyAccelerators: plan.accelerators.map((a) => ({
      minAttainment: a.minAttainment,
      maxAttainment: a.maxAttainment,
      multiplier: a.multiplier,
    })),
    annualBonuses: plan.annualBonuses.map((b) => ({
      minAttainment: b.minAttainment,
      maxAttainment: b.maxAttainment,
      bonusPct: b.bonusPct,
    })),
  };

  const financials: DealFinancials = {
    contractValue: resolvedNcv,
    passThrough: 0,
    taxes: 0,
    bidGmPct,
    finalGmPct,
  };

  const result = computeCommission(financials, planConfig, quarterlyAttainmentPct, collectionPct, useGmPct);

  return {
    ncv: resolvedNcv,
    gmPctUsed: result.gmPctUsed,
    tierRate: result.rate,
    baseCommission: result.baseCommission,
    acceleratorMultiplier: result.quarterlyMultiplier,
    totalCommission: result.totalCommission,
    upfrontAmount: result.upfrontAmount,
    postCollAmount: result.postCollTotal,
    postCollPayableToDate: result.postCollPayableToDate,
    totalPayableToDate: result.totalPayableToDate,
  };
}
