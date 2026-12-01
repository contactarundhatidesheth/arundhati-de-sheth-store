import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

const PRIVATE_SECTION_PREFIXES = ['azure_', 'admin_', 'coupon_'];

export async function GET() {
  try {
    const db = await readDB();
    const safePageSections = (db.pageSections || []).filter(
      (s) => !PRIVATE_SECTION_PREFIXES.some((prefix) => (s.id || '').startsWith(prefix))
    );

    return NextResponse.json(
      { ...db, pageSections: safePageSections },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
        },
      }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Failed to read database' }, { status: 500 });
  }
}
