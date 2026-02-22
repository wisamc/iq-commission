export { default } from 'next-auth/middleware';

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/deals/:path*',
    '/collections/:path*',
    '/targets/:path*',
    '/plans/:path*',
    '/payout-runs/:path*',
    '/adjustments/:path*',
    '/rep-portal/:path*',
    '/users/:path*',
    '/api/deals/:path*',
    '/api/collections/:path*',
    '/api/targets/:path*',
    '/api/commission-plans/:path*',
    '/api/payout-runs/:path*',
    '/api/adjustments/:path*',
    '/api/dashboard/:path*',
    '/api/users/:path*',
    '/api/accounts/:path*',
    '/api/audit-logs/:path*',
    '/api/import/:path*',
    '/api/reps/:path*',
    '/api/reports/:path*',
  ],
};
