import { NextResponse } from 'next/server';

const SUPABASE_STORAGE_PUBLIC_BASE = 'https://radmagmbzuubeqjrncot.supabase.co/storage/v1/object/public/media';

export async function GET(
  req: Request,
  { params }: { params: { path: string[] } }
) {
  try {
    const segments = params.path || [];
    if (segments.length === 0) {
      return new NextResponse('Not Found', { status: 404 });
    }

    // Prevent path traversal
    for (const seg of segments) {
      if (!seg || seg === '.' || seg === '..' || seg.includes('\\')) {
        return new NextResponse('Forbidden', { status: 403 });
      }
    }

    const objectPath = segments.map((s) => encodeURIComponent(decodeURIComponent(s))).join('/');
    const upstreamUrl = `${SUPABASE_STORAGE_PUBLIC_BASE}/${objectPath}`;
    const rangeHeader = req.headers.get('range');

    // Use Cloudflare Workers Edge Cache (caches.default) for full GET responses
    const edgeCache =
      typeof caches !== 'undefined' && (caches as any).default
        ? ((caches as any).default as Cache)
        : null;

    const cacheKey = new Request(req.url.split('?')[0], { method: 'GET' });

    if (edgeCache && !rangeHeader) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const upstreamHeaders: HeadersInit = {};
    if (rangeHeader) {
      upstreamHeaders['Range'] = rangeHeader;
    }

    const upstreamRes = await fetch(upstreamUrl, {
      headers: upstreamHeaders,
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      return new NextResponse(upstreamRes.statusText || 'Media Not Found', {
        status: upstreamRes.status,
      });
    }

    const headers = new Headers();
    const contentType = upstreamRes.headers.get('content-type') || 'application/octet-stream';
    const contentLength = upstreamRes.headers.get('content-length');
    const contentRange = upstreamRes.headers.get('content-range');
    const acceptRanges = upstreamRes.headers.get('accept-ranges');

    headers.set('Content-Type', contentType);
    if (contentLength) headers.set('Content-Length', contentLength);
    if (contentRange) headers.set('Content-Range', contentRange);
    if (acceptRanges) headers.set('Accept-Ranges', acceptRanges);

    // Aggressive 1-year edge + browser caching so repeat loads cost 0 Supabase egress
    headers.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    headers.set('X-Media-Proxy', 'cloudflare-cached');

    const response = new NextResponse(upstreamRes.body, {
      status: upstreamRes.status,
      headers,
    });

    if (edgeCache && !rangeHeader && upstreamRes.status === 200) {
      // Cache in Cloudflare PoP asynchronously without blocking response stream
      try {
        await edgeCache.put(cacheKey, response.clone());
      } catch (e) {
        // Non-fatal if cache put fails
      }
    }

    return response;
  } catch (err: any) {
    console.error('Media proxy error:', err);
    return new NextResponse('Media Proxy Error', { status: 502 });
  }
}
