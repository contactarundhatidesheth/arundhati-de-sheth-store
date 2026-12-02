import { NextResponse } from 'next/server';
import { getD1 } from '@/lib/d1';

export async function GET(
  req: Request,
  { params }: { params: { path: string[] } }
) {
  try {
    const segments = params.path || [];
    if (segments.length === 0) {
      return new NextResponse('Not Found', { status: 404 });
    }

    for (const seg of segments) {
      if (!seg || seg === '.' || seg === '..' || seg.includes('\\')) {
        return new NextResponse('Forbidden', { status: 403 });
      }
    }

    const edgeCache =
      typeof caches !== 'undefined' && (caches as any).default
        ? ((caches as any).default as Cache)
        : null;
    const cacheKey = new Request(req.url.split('?')[0], { method: 'GET' });
    const rangeHeader = req.headers.get('range');

    if (edgeCache && !rangeHeader) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        return cached;
      }
    }

    // Serve D1-uploaded blobs (/api/media/d1/<mediaId>/<filename>)
    if (segments[0] === 'd1' && segments[1]) {
      const mediaId = segments[1];
      const d1 = await getD1();
      if (!d1) {
        return new NextResponse('Database unavailable', { status: 503 });
      }

      const blobMeta = await d1
        .prepare('SELECT id, filename, mime_type, size_bytes FROM media_blobs WHERE id = ?')
        .bind(mediaId)
        .first<{ id: string; filename: string; mime_type: string; size_bytes: number }>();

      if (!blobMeta) {
        return new NextResponse('Media Not Found', { status: 404 });
      }

      const chunksRes = await d1
        .prepare('SELECT data_base64 FROM media_chunks WHERE media_id = ? ORDER BY chunk_index ASC')
        .bind(mediaId)
        .all<{ data_base64: string }>();

      const buffers = (chunksRes.results || []).map((c) => Buffer.from(c.data_base64, 'base64'));
      const fullBuffer = Buffer.concat(buffers);

      const headers = new Headers();
      headers.set('Content-Type', blobMeta.mime_type || 'application/octet-stream');
      headers.set('Content-Length', String(fullBuffer.length));
      headers.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      headers.set('X-Media-Source', 'cloudflare-d1');

      const response = new NextResponse(fullBuffer, { status: 200, headers });

      if (edgeCache) {
        try {
          await edgeCache.put(cacheKey, response.clone());
        } catch { }
      }

      return response;
    }

    // Redirect legacy /api/media/<path> requests cleanly to static /media/<path>
    const cleanPath = segments.map((s) => encodeURIComponent(decodeURIComponent(s))).join('/');
    return NextResponse.redirect(new URL(`/media/${cleanPath}`, req.url), 301);
  } catch (err: any) {
    console.error('Media serve error:', err);
    return new NextResponse('Media Serve Error', { status: 500 });
  }
}
