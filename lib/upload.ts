import { generateId, requireD1 } from '@/lib/d1';

const CHUNK_RAW_BYTES = 450 * 1024; // ~600 KB base64 per row, safely below D1 1 MB param limit
const MAX_D1_MEDIA_BYTES = 4.5 * 1024 * 1024; // 4.5 MB max without R2

export async function saveUpload(file: File): Promise<string> {
  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
    throw new Error('File format is not supported. Please upload an image or video.');
  }

  if (['image/avif', 'image/heic', 'image/heif', 'image/tiff'].includes(file.type)) {
    throw new Error('File format is not supported: Please use JPEG, PNG, or WebP.');
  }

  if (file.size > MAX_D1_MEDIA_BYTES) {
    throw new Error(
      `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB, which exceeds the 4.5 MB Cloudflare D1 upload limit. Please compress it under 4.5 MB or paste an external URL.`
    );
  }

  const d1 = await requireD1();
  const safeFilename = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, '')}`;
  const mediaId = generateId('m_');
  const bytes = Buffer.from(await file.arrayBuffer());
  const chunkCount = Math.max(1, Math.ceil(bytes.length / CHUNK_RAW_BYTES));
  const now = new Date().toISOString();

  const stmts = [
    d1
      .prepare(
        `INSERT INTO media_blobs (id, filename, mime_type, size_bytes, chunk_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .bind(mediaId, safeFilename, file.type || 'application/octet-stream', bytes.length, chunkCount, now),
  ];

  for (let i = 0; i < chunkCount; i++) {
    const slice = bytes.subarray(i * CHUNK_RAW_BYTES, (i + 1) * CHUNK_RAW_BYTES);
    stmts.push(
      d1
        .prepare(`INSERT INTO media_chunks (media_id, chunk_index, data_base64) VALUES (?, ?, ?)`)
        .bind(mediaId, i, slice.toString('base64'))
    );
  }

  await d1.batch(stmts);
  return `/api/media/d1/${mediaId}/${encodeURIComponent(safeFilename)}`;
}
