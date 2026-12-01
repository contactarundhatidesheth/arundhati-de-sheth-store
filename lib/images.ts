import mediaManifest from '@/lib/data/media-manifest.json';

/**
 * Utilities for optimizing and edge-caching media from Cloudflare static assets,
 * Supabase Storage fallback proxy, Shopify CDN, and local assets.
 */

interface OptimizeOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: 'webp' | 'origin';
  resize?: 'contain' | 'cover' | 'fill';
}

const BUNDLED_MEDIA = new Set<string>(Array.isArray(mediaManifest) ? mediaManifest : []);
const SUPABASE_MEDIA_OBJECT_PREFIX = '.supabase.co/storage/v1/object/public/media/';
const SUPABASE_MEDIA_RENDER_PREFIX = '.supabase.co/storage/v1/render/image/public/media/';

/**
 * Resolves a Supabase Storage media URL:
 * 1. If bundled in public/media/ (synced in media-manifest.json), returns `/media/<path>` served directly
 *    from Cloudflare's free Static Assets CDN (zero Supabase egress, immune to Supabase 402).
 * 2. Otherwise (newly uploaded assets), routes via `/api/media/<path>` Cloudflare edge-cached proxy.
 */
export function getCachedMediaUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';

  let objectPath = '';
  if (url.includes(SUPABASE_MEDIA_OBJECT_PREFIX)) {
    objectPath = url.split('?')[0].split(SUPABASE_MEDIA_OBJECT_PREFIX)[1] || '';
  } else if (url.includes(SUPABASE_MEDIA_RENDER_PREFIX)) {
    objectPath = url.split('?')[0].split(SUPABASE_MEDIA_RENDER_PREFIX)[1] || '';
  }

  if (objectPath) {
    const cleanPath = objectPath.replace(/^\/+/, '');
    let decodedPath = cleanPath;
    try {
      decodedPath = decodeURIComponent(cleanPath);
    } catch { }

    if (BUNDLED_MEDIA.has(decodedPath) || BUNDLED_MEDIA.has(cleanPath)) {
      return `/media/${cleanPath}`;
    }
    return `/api/media/${cleanPath}`;
  }

  return url;
}

/**
 * Returns an optimized, edge-cached image URL.
 */
export function getOptimizedImageUrl(
  url: string | null | undefined,
  options: number | OptimizeOptions = 800
): string {
  if (!url || typeof url !== 'string') return '';

  const opts: OptimizeOptions = typeof options === 'number'
    ? { width: options, quality: 80, format: 'webp', resize: 'contain' }
    : { width: options.width || 800, height: options.height, quality: options.quality || 80, format: options.format || 'webp', resize: options.resize || 'contain' };

  const { width = 800, format = 'webp' } = opts;

  if (url.includes(SUPABASE_MEDIA_OBJECT_PREFIX) || url.includes(SUPABASE_MEDIA_RENDER_PREFIX)) {
    return getCachedMediaUrl(url);
  }

  if (url.includes('cdn.shopify.com')) {
    const cleanUrl = url.replace(/([?&])(width|format)=[^&]*/g, '').replace(/&&+/g, '&').replace(/\?&/, '?').replace(/[?&]$/, '');
    const separator = cleanUrl.includes('?') ? '&' : '?';
    return `${cleanUrl}${separator}width=${width}&format=${format}`;
  }

  return url;
}
