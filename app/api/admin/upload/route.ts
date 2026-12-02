import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { saveUpload } from '@/lib/upload';

export async function POST(req: Request) {
  try {
    const token = cookies().get('admin_session_token')?.value;
    if (token !== 'true') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file || typeof file.size !== 'number' || file.size === 0) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const url = await saveUpload(file);
    return NextResponse.json({ success: true, url });
  } catch (err: any) {
    console.error('Admin D1 upload error:', err);
    return NextResponse.json({ error: err?.message || 'Upload failed' }, { status: 500 });
  }
}
