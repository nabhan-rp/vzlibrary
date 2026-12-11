import { NextRequest } from 'next/server';
import { GET as handleApiAuthCallback } from '@/app/api/auth/callback/route';

export const dynamic = 'force-dynamic';

/**
 * Alias route at `/auth/callback` delegating to `/api/auth/callback`
 * so both callback path styles registered in accounts.vz.gay work seamlessly.
 */
export async function GET(request: NextRequest) {
  return handleApiAuthCallback(request);
}
