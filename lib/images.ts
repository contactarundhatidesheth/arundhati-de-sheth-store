/**
 * Utilities for optimizing and edge-caching media from Supabase Storage, Shopify CDN, and local assets.
 */

interface OptimizeOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: 'webp' | 'origin';
  resize?: 'contain' | 'cover' | 'fill';
}

const SUPABASE_MEDIA_OBJECT_PREFIX = '.supabase.co/storage/v1/object/public/media/';
const SUPABASE_MEDIA_RENDER_PREFIX = '.supabase.co/storage/v1/render/image/public/media/';

/**
 * Rewrites Supabase Storage media URLs to the same-origin Cloudflare-cached proxy (/api/media/...)
 * so repeat visitor traffic is served from Cloudflare CDN instead of Supabase Cached Egress.
 */
export function getCachedMediaUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') return '';

  if (url.includes(SUPABASE_MEDIA_OBJECT_PREFIX)) {
    const cleanUrl = url.split('?')[0];
    const objectPath = cleanUrl.split(SUPABASE_MEDIA_OBJECT_PREFIX)[1];
    if (objectPath) return `/api/media/${objectPath}`;
  }

  if (url.includes(SUPABASE_MEDIA_RENDER_PREFIX)) {
    const cleanUrl = url.split('?')[0];
    const objectPath = cleanUrl.split(SUPABASE_MEDIA_RENDER_PREFIX)[1];
    if (objectPath) return `/api/media/${objectPath}`;
  }

  return url;
}

/**
 * Returns an optimized, edge-cached image URL.
 * - Routes Supabase storage images through /api/media/ for Cloudflare edge caching (avoids Free Tier image transformation & egress limits).
 * - Adds width and WebP format query parameters to Shopify CDN images.
 * - Returns original URL for other sources or local paths.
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

  // 1. Supabase Storage: Route through Cloudflare edge-cached /api/media proxy
  if (url.includes(SUPABASE_MEDIA_OBJECT_PREFIX) || url.includes(SUPABASE_MEDIA_RENDER_PREFIX)) {
    return getCachedMediaUrl(url);
  }

  // 2. Shopify CDN
  if (url.includes('cdn.shopify.com')) {
    const cleanUrl = url.replace(/([?&])(width|format)=[^&]*/g, '').replace(/&&+/g, '&').replace(/\?&/, '?').replace(/[?&]$/, '');
    const separator = cleanUrl.includes('?') ? '&' : '?';
    return `${cleanUrl}${separator}width=${width}&format=${format}`;
  }

  return url;
}
