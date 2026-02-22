// Shared types used across the application

export type { UserRole, DealStatus, PayoutRunStatus, AdjustmentType, AdjustmentStatus, PayoutItemType, AuditAction } from '@prisma/client';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface ApiError {
  error: string;
  details?: unknown;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// Dashboard KPIs
export interface DashboardStats {
  totalBookings: number;
  totalCollected: number;
  pendingCommissions: number;
  paidCommissions: number;
  dealsCount: {
    draft: number;
    pendingApproval: number;
    active: number;
    closedOut: number;
    cancelled: number;
  };
  recentCollections: Array<{
    dealId: string;
    dealTitle: string;
    amount: number;
    date: string;
  }>;
  agingDeals: Array<{
    dealId: string;
    dealTitle: string;
    repName: string;
    pendingAmount: number;
    daysSinceLastCollection: number;
  }>;
}

// Deal summary for list views
export interface DealSummary {
  id: string;
  title: string;
  accountName: string;
  repName: string;
  contractValue: number;
  ncv: number | null;
  bidGmPct: number;
  status: string;
  closeDate: string | null;
  totalCollected: number;
  collectionPct: number;
  totalCommission: number | null;
  currency: string;
}
