import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { createAuditLog } from '@/lib/audit';
import { requireAuth, requireRole, toNum } from '@/lib/utils';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const { id } = await params;

  try {
    const plan = await prisma.commissionPlan.findUnique({
      where: { id },
      include: {
        tiers: { orderBy: { minGmPct: 'asc' } },
        accelerators: { orderBy: { minAttainment: 'asc' } },
        annualBonuses: { orderBy: { minAttainment: 'asc' } },
        _count: { select: { calculations: true } },
      },
    });

    if (!plan) {
      return NextResponse.json({ error: 'Commission plan not found' }, { status: 404 });
    }

    return NextResponse.json(plan);
  } catch (error) {
    console.error(`GET /api/commission-plans/${id} error:`, error);
    return NextResponse.json({ error: 'Failed to fetch commission plan' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE']);
  if (roleError) return roleError;

  const { id } = await params;
  const user = session!.user as any;

  try {
    const plan = await prisma.commissionPlan.findUnique({
      where: { id },
      include: {
        _count: { select: { calculations: true } },
      },
    });

    if (!plan) {
      return NextResponse.json({ error: 'Commission plan not found' }, { status: 404 });
    }

    const body = await req.json();
    const {
      name,
      description,
      effectiveFrom,
      effectiveTo,
      upfrontPct,
      postCollPct,
      isDefault,
      marginTiers,
      quarterlyAccelerators,
      annualBonuses,
      createNewVersion,
    } = body;

    // If deals reference this plan, create a new version instead
    if ((plan._count as any).calculations > 0 && !createNewVersion) {
      return NextResponse.json(
        {
          error: 'This plan is referenced by deals. Set createNewVersion=true to create a new version instead.',
          hasReferences: true,
          referenceCount: (plan._count as any).calculations,
        },
        { status: 409 }
      );
    }

    if (createNewVersion) {
      // Create a new plan version based on the current one
      const currentPlan = await prisma.commissionPlan.findUnique({
        where: { id },
        include: {
          tiers: true,
          accelerators: true,
          annualBonuses: true,
        },
      });

      const newPlan = await prisma.commissionPlan.create({
        data: {
          name: name ?? `${currentPlan!.name} (v2)`,
          description: description ?? currentPlan!.description,
          effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : new Date(),
          effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
          upfrontPct: toNum(upfrontPct ?? currentPlan!.upfrontPct),
          postCollPct: toNum(postCollPct ?? currentPlan!.postCollPct),
          isDefault: isDefault ?? currentPlan!.isDefault,
          tiers: {
            create: (marginTiers ?? currentPlan!.tiers).map((tier: any) => ({
              minGmPct: toNum(tier.minGmPct),
              maxGmPct: tier.maxGmPct != null ? toNum(tier.maxGmPct) : null,
              rate: toNum(tier.rate),
            })),
          },
          accelerators: {
            create: (quarterlyAccelerators ?? currentPlan!.accelerators).map((acc: any) => ({
              minAttainment: toNum(acc.minAttainment),
              maxAttainment: acc.maxAttainment != null ? toNum(acc.maxAttainment) : null,
              multiplier: toNum(acc.multiplier),
            })),
          },
          annualBonuses: {
            create: (annualBonuses ?? currentPlan!.annualBonuses).map((bonus: any) => ({
              minAttainment: toNum(bonus.minAttainment),
              maxAttainment: bonus.maxAttainment != null ? toNum(bonus.maxAttainment) : null,
              bonusPct: toNum(bonus.bonusPct),
            })),
          },
        },
        include: {
          tiers: { orderBy: { minGmPct: 'asc' } },
          accelerators: { orderBy: { minAttainment: 'asc' } },
          annualBonuses: { orderBy: { minAttainment: 'asc' } },
        },
      });

      await createAuditLog({
        entityType: 'CommissionPlan',
        entityId: newPlan.id,
        action: 'CREATE',
        userId: user.id,
        after: { ...newPlan, basedOnPlanId: id },
      });

      return NextResponse.json({ newVersion: newPlan });
    }

    // Direct update (no references)
    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (description !== undefined) updateData.description = description;
    if (effectiveFrom !== undefined) updateData.effectiveFrom = new Date(effectiveFrom);
    if (effectiveTo !== undefined) updateData.effectiveTo = effectiveTo ? new Date(effectiveTo) : null;
    if (upfrontPct !== undefined) updateData.upfrontPct = toNum(upfrontPct);
    if (postCollPct !== undefined) updateData.postCollPct = toNum(postCollPct);
    if (isDefault !== undefined) updateData.isDefault = isDefault;

    const before = { ...plan };
    const updated = await prisma.commissionPlan.update({
      where: { id },
      data: updateData,
    });

    // Update tiers if provided
    if (marginTiers) {
      await prisma.marginTier.deleteMany({ where: { planId: id } });
      await prisma.marginTier.createMany({
        data: marginTiers.map((tier: any) => ({
          planId: id,
          minGmPct: toNum(tier.minGmPct),
          maxGmPct: tier.maxGmPct != null ? toNum(tier.maxGmPct) : null,
          rate: toNum(tier.rate),
        })),
      });
    }

    if (quarterlyAccelerators) {
      await prisma.quarterlyAccelerator.deleteMany({ where: { planId: id } });
      await prisma.quarterlyAccelerator.createMany({
        data: quarterlyAccelerators.map((acc: any) => ({
          planId: id,
          minAttainment: toNum(acc.minAttainment),
          maxAttainment: acc.maxAttainment != null ? toNum(acc.maxAttainment) : null,
          multiplier: toNum(acc.multiplier),
        })),
      });
    }

    if (annualBonuses) {
      await prisma.annualBonus.deleteMany({ where: { planId: id } });
      await prisma.annualBonus.createMany({
        data: annualBonuses.map((bonus: any) => ({
          planId: id,
          minAttainment: toNum(bonus.minAttainment),
          maxAttainment: bonus.maxAttainment != null ? toNum(bonus.maxAttainment) : null,
          bonusPct: toNum(bonus.bonusPct),
        })),
      });
    }

    await createAuditLog({
      entityType: 'CommissionPlan',
      entityId: id,
      action: 'UPDATE',
      userId: user.id,
      before,
      after: updated,
    });

    const fullPlan = await prisma.commissionPlan.findUnique({
      where: { id },
      include: {
        tiers: { orderBy: { minGmPct: 'asc' } },
        accelerators: { orderBy: { minAttainment: 'asc' } },
        annualBonuses: { orderBy: { minAttainment: 'asc' } },
      },
    });

    return NextResponse.json(fullPlan);
  } catch (error) {
    console.error(`PATCH /api/commission-plans/${id} error:`, error);
    return NextResponse.json({ error: 'Failed to update commission plan' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  const authError = requireAuth(session);
  if (authError) return authError;

  const roleError = requireRole(session, ['ADMIN', 'FINANCE']);
  if (roleError) return roleError;

  const { id } = await params;
  const user = session!.user as any;

  try {
    const plan = await prisma.commissionPlan.findUnique({ where: { id } });
    if (!plan) {
      return NextResponse.json({ error: 'Commission plan not found' }, { status: 404 });
    }

    // Soft delete: set effectiveTo = now
    const updated = await prisma.commissionPlan.update({
      where: { id },
      data: { effectiveTo: new Date() },
    });

    await createAuditLog({
      entityType: 'CommissionPlan',
      entityId: id,
      action: 'SOFT_DELETE',
      userId: user.id,
      before: plan,
      after: updated,
    });

    return NextResponse.json({ success: true, effectiveTo: updated.effectiveTo });
  } catch (error) {
    console.error(`DELETE /api/commission-plans/${id} error:`, error);
    return NextResponse.json({ error: 'Failed to delete commission plan' }, { status: 500 });
  }
}
