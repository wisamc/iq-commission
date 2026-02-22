/**
 * Seed Data — IQ Commission Management System
 *
 * Demo scenarios:
 * 1. Deal: 28% GM, 105% quarterly attainment → 1.25x multiplier (Ahmed, SCADA)
 * 2. Deal: 32% GM, 160% quarterly attainment → 1.5x multiplier (Sara, Hospital)
 * 3. Deal: 17% GM, 65% attainment → 1.0x, only 40% collected (Omar, Qatar Rail)
 * 4. Deal: Cancelled → clawback −6,500 (Ahmed, Port Surveillance)
 * 5. Deal: Closed out with margin deterioration 26%→18% → true-up −41,250 (Ahmed, Traffic Mgmt)
 * 6. Deal: Pending approval, milestone-based (Sara, Refinery)
 */

import {
  PrismaClient,
  UserRole,
  DealStatus,
  PaymentScheduleType,
  TargetPeriod,
  AdjustmentType,
  AdjustmentStatus,
  ApprovalStatus,
  AuditAction,
  PayoutItemType,
  PayoutRunStatus,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Decimal } from '@prisma/client/runtime/library';

const prisma = new PrismaClient();
const d = (n: number) => new Decimal(n);

async function main() {
  console.log('🌱 Seeding IQ Commission database...\n');

  // ── Clean state ──────────────────────────────────────────────────────────
  const tables = [
    'AuditLog','PayoutItem','PayoutRun','Adjustment','Approval',
    'CommissionCalculation','Collection','PaymentMilestone','Deal',
    'Target','AnnualBonus','QuarterlyAccelerator','MarginTier',
    'CommissionPlan','Account','User',
  ];
  for (const t of tables) {
    await (prisma as any)[t.charAt(0).toLowerCase() + t.slice(1)].deleteMany();
  }

  // ── Commission Plan ──────────────────────────────────────────────────────
  const plan = await prisma.commissionPlan.create({
    data: {
      name: 'IQ Standard Plan 2025',
      description: 'Default plan effective Jan 2025. Margin tiers, quarterly accelerators, annual bonuses.',
      effectiveFrom: new Date('2025-01-01'),
      isDefault: true,
      upfrontPct: d(0.20),
      postCollPct: d(0.80),
      currency: 'QAR',
      tiers: {
        create: [
          { minGmPct: d(0.00), maxGmPct: d(0.15), rate: d(0.000), sortOrder: 0 },
          { minGmPct: d(0.15), maxGmPct: d(0.20), rate: d(0.015), sortOrder: 1 },
          { minGmPct: d(0.20), maxGmPct: d(0.25), rate: d(0.020), sortOrder: 2 },
          { minGmPct: d(0.25), maxGmPct: d(0.30), rate: d(0.025), sortOrder: 3 },
          { minGmPct: d(0.30), maxGmPct: null,     rate: d(0.030), sortOrder: 4 },
        ],
      },
      accelerators: {
        create: [
          { minAttainment: d(0.00), maxAttainment: d(0.90), multiplier: d(1.000), sortOrder: 0 },
          { minAttainment: d(0.90), maxAttainment: d(1.00), multiplier: d(1.100), sortOrder: 1 },
          { minAttainment: d(1.00), maxAttainment: d(1.20), multiplier: d(1.250), sortOrder: 2 },
          { minAttainment: d(1.20), maxAttainment: null,    multiplier: d(1.500), sortOrder: 3 },
        ],
      },
      annualBonuses: {
        create: [
          { minAttainment: d(1.00), maxAttainment: d(1.10), bonusPct: d(0.05), sortOrder: 0 },
          { minAttainment: d(1.10), maxAttainment: d(1.25), bonusPct: d(0.10), sortOrder: 1 },
          { minAttainment: d(1.25), maxAttainment: null,    bonusPct: d(0.15), sortOrder: 2 },
        ],
      },
    },
  });

  // ── Users ────────────────────────────────────────────────────────────────
  const pw = await bcrypt.hash('Password123!', 10);
  const admin    = await prisma.user.create({ data: { email: 'admin@iq.qa',    name: 'System Admin',          role: UserRole.ADMIN,         password: pw } });
  const finance  = await prisma.user.create({ data: { email: 'finance@iq.qa',  name: 'Fatima Al-Rashidi',     role: UserRole.FINANCE,       password: pw } });
  const salesOps = await prisma.user.create({ data: { email: 'salesops@iq.qa', name: 'Rania Khalil',          role: UserRole.SALES_OPS,     password: pw } });
  const manager  = await prisma.user.create({ data: { email: 'manager@iq.qa',  name: 'Khalid Al-Mansoori',    role: UserRole.SALES_MANAGER, password: pw } });
  const ahmed    = await prisma.user.create({ data: { email: 'ahmed@iq.qa',    name: 'Ahmed Al-Farsi',        role: UserRole.REP,           password: pw } });
  const sara     = await prisma.user.create({ data: { email: 'sara@iq.qa',     name: 'Sara Hassan',           role: UserRole.REP,           password: pw } });
  const omar     = await prisma.user.create({ data: { email: 'omar@iq.qa',     name: 'Omar Nasser',           role: UserRole.REP,           password: pw } });

  // ── Accounts ─────────────────────────────────────────────────────────────
  const qatarGas     = await prisma.account.create({ data: { name: 'Qatar Gas Authority',         industry: 'Energy',         country: 'QA' } });
  const hamadHosp    = await prisma.account.create({ data: { name: 'Hamad Medical Corporation',   industry: 'Healthcare',     country: 'QA' } });
  const qatarRail    = await prisma.account.create({ data: { name: 'Qatar Rail',                  industry: 'Transportation', country: 'QA' } });
  const mwaniQatar   = await prisma.account.create({ data: { name: 'Mwani Qatar (Ports)',         industry: 'Logistics',      country: 'QA' } });
  const ashghal      = await prisma.account.create({ data: { name: 'Ashghal (Public Works)',      industry: 'Government',     country: 'QA' } });

  // ── Targets ──────────────────────────────────────────────────────────────
  await prisma.target.createMany({ data: [
    { repId: ahmed.id, period: TargetPeriod.QUARTERLY, year: 2025, quarter: 1, amount: d(2_000_000) },
    { repId: ahmed.id, period: TargetPeriod.QUARTERLY, year: 2025, quarter: 2, amount: d(2_000_000) },
    { repId: ahmed.id, period: TargetPeriod.ANNUAL,    year: 2025, quarter: null, amount: d(8_000_000) },
    { repId: sara.id,  period: TargetPeriod.QUARTERLY, year: 2025, quarter: 1, amount: d(1_500_000) },
    { repId: sara.id,  period: TargetPeriod.ANNUAL,    year: 2025, quarter: null, amount: d(6_000_000) },
    { repId: omar.id,  period: TargetPeriod.QUARTERLY, year: 2025, quarter: 1, amount: d(1_000_000) },
    { repId: omar.id,  period: TargetPeriod.ANNUAL,    year: 2025, quarter: null, amount: d(4_000_000) },
  ]});

  // ── DEAL 1: Ahmed — SCADA Upgrade (28% GM, 1.25x) ────────────────────────
  console.log('Creating Deal 1: SCADA Upgrade...');
  const deal1 = await prisma.deal.create({ data: {
    accountId: qatarGas.id, repId: ahmed.id,
    title: 'SCADA Upgrade & Network Integration',
    description: 'Full SCADA system upgrade with fibre network integration for offshore facilities.',
    signatureDate: new Date('2025-01-15'), closeDate: new Date('2025-01-15'),
    currency: 'QAR', contractValue: d(2_100_000), passThrough: d(600_000), taxes: d(0), cogs: d(1_094_400),
    ncv: d(1_500_000), bidGmPct: d(0.28),
    status: DealStatus.ACTIVE, paymentScheduleType: PaymentScheduleType.PRO_RATA,
    closeQuarter: 1, closeYear: 2025,
    passThroughBreakdown: { hardware: 400000, subcontractor: 150000, shipping: 50000 },
    notes: 'Q1 flagship deal.',
  }});
  await prisma.approval.create({ data: {
    dealId: deal1.id, approverId: finance.id, status: ApprovalStatus.APPROVED,
    approvedAt: new Date('2025-01-18'), notes: 'Pass-through verified. NCV and GM% confirmed.',
  }});
  // NCV=1,500,000 | rate=2.5% | base=37,500 | 1.25x | total=46,875 | up=9,375 | post=37,500
  const calc1 = await prisma.commissionCalculation.create({ data: {
    dealId: deal1.id, planId: plan.id, repId: ahmed.id, calculatedById: finance.id,
    ncv: d(1_500_000), bidGmPct: d(0.28), upfrontPct: d(0.20), postCollPct: d(0.80),
    tierRate: d(0.025), quarterlyAttainmentPct: d(1.05), acceleratorMultiplier: d(1.25),
    baseCommission: d(37_500), totalCommission: d(46_875), upfrontAmount: d(9_375), postCollAmount: d(37_500),
    isActive: true, approvedAt: new Date('2025-01-18'), approvedById: finance.id,
    snapshotData: { ncv: 1500000, gmPct: 0.28, rate: 0.025, multiplier: 1.25 },
  }});
  await prisma.collection.createMany({ data: [
    { dealId: deal1.id, date: new Date('2025-02-28'), amount: d(840_000), method: 'Bank Transfer', reference: 'QG-2025-0041', invoiceRef: 'INV-2025-001', createdById: finance.id },
    { dealId: deal1.id, date: new Date('2025-04-15'), amount: d(630_000), method: 'Bank Transfer', reference: 'QG-2025-0067', invoiceRef: 'INV-2025-002', createdById: finance.id },
  ]});
  // 1,470,000/2,100,000 = 70% collected

  // ── DEAL 2: Sara — Hospital IT (32% GM, 1.5x) ─────────────────────────────
  console.log('Creating Deal 2: Hospital IT...');
  const deal2 = await prisma.deal.create({ data: {
    accountId: hamadHosp.id, repId: sara.id,
    title: 'Hospital IT Infrastructure Refresh',
    description: 'Data centre refresh, server virtualisation, backup solution for HMC.',
    signatureDate: new Date('2025-01-08'), closeDate: new Date('2025-01-08'),
    currency: 'QAR', contractValue: d(3_200_000), passThrough: d(800_000), taxes: d(0), cogs: d(1_632_000),
    ncv: d(2_400_000), bidGmPct: d(0.32),
    status: DealStatus.ACTIVE, paymentScheduleType: PaymentScheduleType.PRO_RATA,
    closeQuarter: 1, closeYear: 2025,
    passThroughBreakdown: { hardware: 650000, softwareLicenses: 100000, shipping: 50000 },
    notes: 'Fully collected.',
  }});
  await prisma.approval.create({ data: {
    dealId: deal2.id, approverId: finance.id, status: ApprovalStatus.APPROVED,
    approvedAt: new Date('2025-01-10'), notes: 'Approved.',
  }});
  // NCV=2,400,000 | rate=3.0% | base=72,000 | 1.5x | total=108,000 | up=21,600 | post=86,400
  const calc2 = await prisma.commissionCalculation.create({ data: {
    dealId: deal2.id, planId: plan.id, repId: sara.id, calculatedById: finance.id,
    ncv: d(2_400_000), bidGmPct: d(0.32), upfrontPct: d(0.20), postCollPct: d(0.80),
    tierRate: d(0.030), quarterlyAttainmentPct: d(1.60), acceleratorMultiplier: d(1.50),
    baseCommission: d(72_000), totalCommission: d(108_000), upfrontAmount: d(21_600), postCollAmount: d(86_400),
    isActive: true, approvedAt: new Date('2025-01-10'), approvedById: finance.id,
    snapshotData: { ncv: 2400000, gmPct: 0.32, rate: 0.03, multiplier: 1.5 },
  }});
  await prisma.collection.createMany({ data: [
    { dealId: deal2.id, date: new Date('2025-03-10'), amount: d(1_600_000), method: 'Bank Transfer', reference: 'HMC-2025-T1', invoiceRef: 'INV-2025-003', createdById: finance.id },
    { dealId: deal2.id, date: new Date('2025-04-20'), amount: d(1_600_000), method: 'Bank Transfer', reference: 'HMC-2025-T2', invoiceRef: 'INV-2025-004', createdById: finance.id },
  ]});

  // ── DEAL 3: Omar — Qatar Rail (17% GM, 1.0x, aging) ──────────────────────
  console.log('Creating Deal 3: Qatar Rail...');
  const deal3 = await prisma.deal.create({ data: {
    accountId: qatarRail.id, repId: omar.id,
    title: 'Passenger Counting System',
    description: 'Automated passenger counting and analytics for metro stations.',
    signatureDate: new Date('2025-01-20'), closeDate: new Date('2025-01-20'),
    currency: 'QAR', contractValue: d(950_000), passThrough: d(300_000), taxes: d(0), cogs: d(537_750),
    ncv: d(650_000), bidGmPct: d(0.17),
    status: DealStatus.ACTIVE, paymentScheduleType: PaymentScheduleType.PRO_RATA,
    closeQuarter: 1, closeYear: 2025,
    passThroughBreakdown: { hardware: 250000, shipping: 30000, authorityFees: 20000 },
    notes: 'Strategic deal. 40% collected, rest aging.',
  }});
  await prisma.approval.create({ data: {
    dealId: deal3.id, approverId: finance.id, status: ApprovalStatus.APPROVED,
    approvedAt: new Date('2025-01-22'), notes: 'Low margin approved for strategic reasons.',
  }});
  // NCV=650,000 | rate=1.5% | base=9,750 | 1.0x | total=9,750 | up=1,950 | post=7,800
  const calc3 = await prisma.commissionCalculation.create({ data: {
    dealId: deal3.id, planId: plan.id, repId: omar.id, calculatedById: finance.id,
    ncv: d(650_000), bidGmPct: d(0.17), upfrontPct: d(0.20), postCollPct: d(0.80),
    tierRate: d(0.015), quarterlyAttainmentPct: d(0.65), acceleratorMultiplier: d(1.00),
    baseCommission: d(9_750), totalCommission: d(9_750), upfrontAmount: d(1_950), postCollAmount: d(7_800),
    isActive: true, approvedAt: new Date('2025-01-22'), approvedById: finance.id,
    snapshotData: { ncv: 650000, gmPct: 0.17, rate: 0.015, multiplier: 1.0 },
  }});
  await prisma.collection.create({ data: {
    dealId: deal3.id, date: new Date('2025-03-25'), amount: d(380_000), method: 'Cheque',
    reference: 'QR-2025-0023', invoiceRef: 'INV-2025-005', createdById: finance.id,
  }});

  // ── DEAL 4: Ahmed — Cancelled (clawback) ──────────────────────────────────
  console.log('Creating Deal 4: Cancelled (clawback)...');
  const deal4 = await prisma.deal.create({ data: {
    accountId: mwaniQatar.id, repId: ahmed.id,
    title: 'Port Surveillance System',
    description: 'IP CCTV and access control for Hamad Port expansion.',
    signatureDate: new Date('2025-02-01'), closeDate: new Date('2025-02-01'),
    currency: 'QAR', contractValue: d(1_800_000), passThrough: d(500_000), taxes: d(0), cogs: d(1_040_000),
    ncv: d(1_300_000), bidGmPct: d(0.22),
    status: DealStatus.CANCELLED, cancellationDate: new Date('2025-03-15'),
    paymentScheduleType: PaymentScheduleType.PRO_RATA,
    closeQuarter: 1, closeYear: 2025,
    passThroughBreakdown: { hardware: 400000, softwareLicenses: 60000, shipping: 40000 },
    notes: 'Client cancelled — budget freeze.',
  }});
  await prisma.approval.create({ data: {
    dealId: deal4.id, approverId: finance.id, status: ApprovalStatus.APPROVED,
    approvedAt: new Date('2025-02-05'),
  }});
  const calc4 = await prisma.commissionCalculation.create({ data: {
    dealId: deal4.id, planId: plan.id, repId: ahmed.id, calculatedById: finance.id,
    ncv: d(1_300_000), bidGmPct: d(0.22), upfrontPct: d(0.20), postCollPct: d(0.80),
    tierRate: d(0.020), quarterlyAttainmentPct: d(1.05), acceleratorMultiplier: d(1.25),
    baseCommission: d(26_000), totalCommission: d(32_500), upfrontAmount: d(6_500), postCollAmount: d(26_000),
    isActive: true, approvedAt: new Date('2025-02-05'), approvedById: finance.id,
  }});
  const clawbackAdj = await prisma.adjustment.create({ data: {
    dealId: deal4.id, repId: ahmed.id,
    type: AdjustmentType.CANCELLATION_CLAWBACK, amount: d(-6_500),
    description: 'Clawback: Port Surveillance cancelled before collection. Upfront commission recovered.',
    status: AdjustmentStatus.APPROVED, approvedById: finance.id, approvedAt: new Date('2025-03-20'),
    notes: 'Client confirmed budget freeze. Deal cancelled 2025-03-15.',
  }});

  // ── DEAL 5: Ahmed — Margin True-Up ────────────────────────────────────────
  console.log('Creating Deal 5: Ashghal margin true-up...');
  const deal5 = await prisma.deal.create({ data: {
    accountId: ashghal.id, repId: ahmed.id,
    title: 'Smart Traffic Management System',
    description: 'City-wide traffic management and variable message signs.',
    signatureDate: new Date('2025-02-10'), closeDate: new Date('2025-02-10'),
    currency: 'QAR', contractValue: d(4_500_000), passThrough: d(1_200_000), taxes: d(0), cogs: d(2_574_000),
    ncv: d(3_300_000), bidGmPct: d(0.26), finalGmPct: d(0.18),
    hasMarginDeteriorated: true, deteriorationAttributedToSales: true,
    deteriorationNotes: 'Client negotiated 8% price reduction on VMS units. Sales concession.',
    status: DealStatus.CLOSED_OUT, closeoutDate: new Date('2025-04-30'),
    paymentScheduleType: PaymentScheduleType.PRO_RATA,
    closeQuarter: 1, closeYear: 2025,
    passThroughBreakdown: { hardware: 900000, subcontractor: 200000, authorityFees: 100000 },
    notes: 'Closed out April 2025. Margin true-up applied.',
  }});
  await prisma.approval.create({ data: {
    dealId: deal5.id, approverId: finance.id, status: ApprovalStatus.APPROVED,
    approvedAt: new Date('2025-02-14'), notes: 'Approved at bid GM 26%.',
  }});
  // Original calc (bid GM 26%, 1.25x): NCV=3,300,000 | rate=2.5% | total=103,125
  const calc5orig = await prisma.commissionCalculation.create({ data: {
    dealId: deal5.id, planId: plan.id, repId: ahmed.id, calculatedById: finance.id,
    ncv: d(3_300_000), bidGmPct: d(0.26), upfrontPct: d(0.20), postCollPct: d(0.80),
    tierRate: d(0.025), quarterlyAttainmentPct: d(1.05), acceleratorMultiplier: d(1.25),
    baseCommission: d(82_500), totalCommission: d(103_125), upfrontAmount: d(20_625), postCollAmount: d(82_500),
    isActive: false, approvedAt: new Date('2025-02-14'), approvedById: finance.id,
  }});
  // True-up calc (final GM 18%, same 1.25x): rate=1.5% | total=61,875 | adjustment=-41,250
  const calc5trueup = await prisma.commissionCalculation.create({ data: {
    dealId: deal5.id, planId: plan.id, repId: ahmed.id, calculatedById: finance.id,
    ncv: d(3_300_000), bidGmPct: d(0.18), upfrontPct: d(0.20), postCollPct: d(0.80),
    tierRate: d(0.015), quarterlyAttainmentPct: d(1.05), acceleratorMultiplier: d(1.25),
    baseCommission: d(49_500), totalCommission: d(61_875), upfrontAmount: d(12_375), postCollAmount: d(49_500),
    isActive: true, isTrueUp: true, previousCalcId: calc5orig.id,
    trueUpReason: 'Final GM 18% < Bid GM 26%. Sales concession (price reduction on VMS units).',
    approvedAt: new Date('2025-05-02'), approvedById: finance.id,
  }});
  const trueupAdj = await prisma.adjustment.create({ data: {
    dealId: deal5.id, repId: ahmed.id,
    type: AdjustmentType.MARGIN_TRUEUP, amount: d(-41_250),
    description: 'Margin true-up: GM dropped 26%→18% due to sales price concession. Commission recalculated at 1.5%.',
    status: AdjustmentStatus.APPROVED, approvedById: finance.id, approvedAt: new Date('2025-05-02'),
  }});
  await prisma.collection.createMany({ data: [
    { dealId: deal5.id, date: new Date('2025-03-30'), amount: d(2_000_000), method: 'Bank Transfer', reference: 'ASH-2025-0081', createdById: finance.id },
    { dealId: deal5.id, date: new Date('2025-04-28'), amount: d(1_600_000), method: 'Bank Transfer', reference: 'ASH-2025-0102', createdById: finance.id },
  ]});

  // ── DEAL 6: Sara — Pending Approval, Milestones ───────────────────────────
  console.log('Creating Deal 6: Refinery Safety (pending)...');
  const deal6 = await prisma.deal.create({ data: {
    accountId: qatarGas.id, repId: sara.id,
    title: 'Refinery Safety Interlock Systems',
    description: 'SIL-2 safety interlock systems for refinery expansion.',
    signatureDate: new Date('2025-04-05'), closeDate: new Date('2025-04-05'),
    currency: 'QAR', contractValue: d(1_750_000), passThrough: d(350_000), taxes: d(0), cogs: d(980_000),
    ncv: d(1_400_000), bidGmPct: d(0.30),
    status: DealStatus.PENDING_APPROVAL, paymentScheduleType: PaymentScheduleType.MILESTONE,
    closeQuarter: 2, closeYear: 2025,
    passThroughBreakdown: { hardware: 280000, authorityFees: 70000 },
    notes: 'Milestone-based. Awaiting Finance approval.',
  }});
  await prisma.approval.create({ data: {
    dealId: deal6.id, status: ApprovalStatus.PENDING,
    notes: 'Please review pass-through and milestone schedule.',
  }});
  await prisma.paymentMilestone.createMany({ data: [
    { dealId: deal6.id, name: 'Mobilisation & Design',  dueDate: new Date('2025-06-01'), amount: d(350_000), releasesPct: d(0.20) },
    { dealId: deal6.id, name: 'Equipment Delivery',      dueDate: new Date('2025-09-01'), amount: d(700_000), releasesPct: d(0.40) },
    { dealId: deal6.id, name: 'Installation & Testing',  dueDate: new Date('2025-11-01'), amount: d(525_000), releasesPct: d(0.30) },
    { dealId: deal6.id, name: 'Final Acceptance',        dueDate: new Date('2025-12-31'), amount: d(175_000), releasesPct: d(0.10) },
  ]});

  // ── Payout Run — March 2025 (LOCKED) ─────────────────────────────────────
  console.log('Creating March 2025 payout run (LOCKED)...');
  const runMar = await prisma.payoutRun.create({ data: {
    periodMonth: 3, periodYear: 2025, status: PayoutRunStatus.LOCKED, currency: 'QAR',
    generatedById: finance.id, approvedAt: new Date('2025-04-02'), approvedById: finance.id,
    lockedAt: new Date('2025-04-03'), lockedById: admin.id,
    notes: 'Q1 2025 upfront commissions.',
  }});
  const items_mar = await Promise.all([
    prisma.payoutItem.create({ data: { runId: runMar.id, repId: ahmed.id, dealId: deal1.id, calculationId: calc1.id, type: PayoutItemType.UPFRONT,  description: 'Upfront — SCADA Upgrade',           amount: d(9_375), currency: 'QAR' }}),
    prisma.payoutItem.create({ data: { runId: runMar.id, repId: ahmed.id, dealId: deal4.id, calculationId: calc4.id, type: PayoutItemType.UPFRONT,  description: 'Upfront — Port Surveillance',       amount: d(6_500), currency: 'QAR' }}),
    prisma.payoutItem.create({ data: { runId: runMar.id, repId: ahmed.id, dealId: deal5.id, calculationId: calc5orig.id, type: PayoutItemType.UPFRONT, description: 'Upfront — Traffic Mgmt System',  amount: d(20_625), currency: 'QAR' }}),
    prisma.payoutItem.create({ data: { runId: runMar.id, repId: sara.id,  dealId: deal2.id, calculationId: calc2.id, type: PayoutItemType.UPFRONT,  description: 'Upfront — Hospital IT Refresh',     amount: d(21_600), currency: 'QAR' }}),
    prisma.payoutItem.create({ data: { runId: runMar.id, repId: omar.id,  dealId: deal3.id, calculationId: calc3.id, type: PayoutItemType.UPFRONT,  description: 'Upfront — Passenger Counting',      amount: d(1_950), currency: 'QAR' }}),
  ]);
  await prisma.payoutRun.update({ where: { id: runMar.id }, data: { totalAmount: d(60_050) } });

  // ── Payout Run — May 2025 (APPROVED) ──────────────────────────────────────
  console.log('Creating May 2025 payout run (APPROVED)...');
  const runMay = await prisma.payoutRun.create({ data: {
    periodMonth: 5, periodYear: 2025, status: PayoutRunStatus.APPROVED, currency: 'QAR',
    generatedById: finance.id, approvedAt: new Date('2025-06-03'), approvedById: finance.id,
    notes: 'May 2025: collection-based + clawback + true-up.',
  }});
  await Promise.all([
    // Ahmed: deal1 post-coll at 70% = 37,500 * 0.70 = 26,250
    prisma.payoutItem.create({ data: { runId: runMay.id, repId: ahmed.id, dealId: deal1.id, calculationId: calc1.id, type: PayoutItemType.POST_COLLECTION, description: 'Post-collection — SCADA (70%)', amount: d(26_250), currency: 'QAR' }}),
    // Ahmed: deal5 post-coll at 80% = 49,500 * 0.80 = 39,600 (true-up rate)
    prisma.payoutItem.create({ data: { runId: runMay.id, repId: ahmed.id, dealId: deal5.id, calculationId: calc5trueup.id, type: PayoutItemType.POST_COLLECTION, description: 'Post-collection — Traffic Mgmt (80%, true-up rate)', amount: d(39_600), currency: 'QAR' }}),
    // Ahmed: clawback deal4
    prisma.payoutItem.create({ data: { runId: runMay.id, repId: ahmed.id, dealId: deal4.id, type: PayoutItemType.CLAWBACK, description: 'Clawback — Port Surveillance (cancelled)', amount: d(-6_500), currency: 'QAR', adjustmentId: clawbackAdj.id }}),
    // Ahmed: margin true-up deal5
    prisma.payoutItem.create({ data: { runId: runMay.id, repId: ahmed.id, dealId: deal5.id, type: PayoutItemType.ADJUSTMENT, description: 'Margin true-up — Traffic Mgmt GM 26%→18%', amount: d(-41_250), currency: 'QAR', adjustmentId: trueupAdj.id }}),
    // Sara: deal2 fully collected
    prisma.payoutItem.create({ data: { runId: runMay.id, repId: sara.id, dealId: deal2.id, calculationId: calc2.id, type: PayoutItemType.POST_COLLECTION, description: 'Post-collection — Hospital IT (100%)', amount: d(86_400), currency: 'QAR' }}),
    // Omar: deal3 40% collected
    prisma.payoutItem.create({ data: { runId: runMay.id, repId: omar.id, dealId: deal3.id, calculationId: calc3.id, type: PayoutItemType.POST_COLLECTION, description: 'Post-collection — Qatar Rail (40%)', amount: d(3_120), currency: 'QAR' }}),
  ]);
  await prisma.adjustment.updateMany({ where: { id: { in: [clawbackAdj.id, trueupAdj.id] } }, data: { status: AdjustmentStatus.APPLIED, appliedToRunId: runMay.id } });
  // Ahmed: 26,250 + 39,600 - 6,500 - 41,250 = 18,100 | Sara: 86,400 | Omar: 3,120 | Total: 107,620
  await prisma.payoutRun.update({ where: { id: runMay.id }, data: { totalAmount: d(107_620) } });

  // ── Annual Bonus Placeholder ───────────────────────────────────────────────
  await prisma.adjustment.create({ data: {
    repId: sara.id, type: AdjustmentType.ANNUAL_BONUS, amount: d(10_800),
    description: 'Annual overachievement bonus — Sara Hassan FY2025 (est. 110% attainment, +10%)',
    status: AdjustmentStatus.PENDING,
    notes: 'Pending year-end validation and Finance approval.',
  }});

  // ── Audit Log ─────────────────────────────────────────────────────────────
  await prisma.auditLog.createMany({ data: [
    { userId: ahmed.id, entityType: 'deal', entityId: deal1.id, dealId: deal1.id, action: AuditAction.CREATE, after: { status: 'DRAFT', title: 'SCADA Upgrade' }, timestamp: new Date('2025-01-14') },
    { userId: finance.id, entityType: 'deal', entityId: deal1.id, dealId: deal1.id, action: AuditAction.APPROVE, before: { status: 'PENDING_APPROVAL' }, after: { status: 'ACTIVE' }, timestamp: new Date('2025-01-18') },
    { userId: finance.id, entityType: 'deal', entityId: deal4.id, dealId: deal4.id, action: AuditAction.CANCEL, before: { status: 'ACTIVE' }, after: { status: 'CANCELLED' }, metadata: { reason: 'Client budget freeze' }, timestamp: new Date('2025-03-15') },
    { userId: finance.id, entityType: 'deal', entityId: deal5.id, dealId: deal5.id, action: AuditAction.CLOSEOUT, before: { status: 'ACTIVE', bidGmPct: '0.26' }, after: { status: 'CLOSED_OUT', finalGmPct: '0.18' }, timestamp: new Date('2025-04-30') },
    { userId: finance.id, entityType: 'payout_run', entityId: runMar.id, action: AuditAction.LOCK, after: { status: 'LOCKED', total: '60050' }, timestamp: new Date('2025-04-03') },
  ]});

  console.log('\n✅ Seed complete!\n');
  console.log('Demo Credentials (password for all: Password123!)');
  console.log('  admin@iq.qa    → ADMIN');
  console.log('  finance@iq.qa  → FINANCE (approve deals, payouts)');
  console.log('  salesops@iq.qa → SALES_OPS');
  console.log('  manager@iq.qa  → SALES_MANAGER');
  console.log('  ahmed@iq.qa    → REP (main demo rep, 3 deals)');
  console.log('  sara@iq.qa     → REP (2 deals + annual bonus pending)');
  console.log('  omar@iq.qa     → REP (1 deal, aging collections)');
}

main()
  .catch((e) => { console.error('Seed failed:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
