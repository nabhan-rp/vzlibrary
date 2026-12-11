import { NextRequest } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { handleInternalUserSummaryRequest } from '@/lib/userSummary';

export const dynamic = 'force-dynamic';

/**
 * Strictly Read-Only Internal Summary RPC for `myaccount.vz.gay` (`vzdashboard`).
 * Route: GET /internal/v1/user-summary?serviceId=<library|books|comic|manga|science-knowledge>&domain=<domain>
 */
export async function GET(request: NextRequest) {
  return handleInternalUserSummaryRequest(request, getCloudflareEnv());
}
