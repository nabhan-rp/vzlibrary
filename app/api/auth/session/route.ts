import { NextRequest, NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cloudflareEnv';
import { authenticateLibraryRequest, VZ_MYACCOUNT_DEFAULT_URL } from '@/lib/vzAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const cfEnv = getCloudflareEnv();
  const user = await authenticateLibraryRequest(request, cfEnv);

  if (!user) {
    return NextResponse.json(
      {
        ok: true,
        authenticated: false,
        user: null,
        myAccountUrl: cfEnv.VZ_MYACCOUNT_URL || VZ_MYACCOUNT_DEFAULT_URL,
      },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      authenticated: true,
      user: {
        name: user.name,
        username: user.preferredUsername,
        email: user.primaryEmail,
        vzMail: user.vzMail,
      },
      myAccountUrl: cfEnv.VZ_MYACCOUNT_URL || VZ_MYACCOUNT_DEFAULT_URL,
    },
    {
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
