import cmsSnapshot from '@/lib/data/cms-snapshot.json';

export interface D1PreparedStatement {
  bind(...values: any[]): D1PreparedStatement;
  first<T = any>(colName?: string): Promise<T | null>;
  run<T = any>(): Promise<{ success: boolean; meta?: any; results?: T[] }>;
  all<T = any>(): Promise<{ success: boolean; results?: T[] }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = any>(statements: D1PreparedStatement[]): Promise<Array<{ success: boolean; results?: T[] }>>;
  exec(query: string): Promise<any>;
}

const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, handle TEXT NOT NULL, title TEXT NOT NULL, description TEXT DEFAULT '', price REAL NOT NULL DEFAULT 0, compare_at_price REAL, category TEXT DEFAULT '', metal TEXT DEFAULT '', collection TEXT DEFAULT '', tags TEXT DEFAULT '[]', images TEXT DEFAULT '[]', specs TEXT DEFAULT '{}', is_new INTEGER DEFAULT 0, is_bespoke INTEGER DEFAULT 0, is_price_on_request INTEGER DEFAULT 0, in_stock INTEGER DEFAULT 1, is_active INTEGER DEFAULT 1, sequence INTEGER DEFAULT 999)`,
  `CREATE INDEX IF NOT EXISTS idx_products_handle ON products(handle)`,
  `CREATE INDEX IF NOT EXISTS idx_products_sequence ON products(sequence)`,
  `CREATE TABLE IF NOT EXISTS catalogues (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT DEFAULT '', image TEXT DEFAULT '', link TEXT DEFAULT '', year TEXT DEFAULT '', featured INTEGER DEFAULT 0, sequence INTEGER DEFAULT 999)`,
  `CREATE TABLE IF NOT EXISTS blogs (id TEXT PRIMARY KEY, publication TEXT DEFAULT '', date TEXT DEFAULT '', title TEXT NOT NULL, excerpt TEXT DEFAULT '', image TEXT DEFAULT '', link TEXT DEFAULT '', sequence INTEGER DEFAULT 999)`,
  `CREATE TABLE IF NOT EXISTS testimonials (id TEXT PRIMARY KEY, quote TEXT DEFAULT '', author TEXT NOT NULL, location TEXT DEFAULT '', image TEXT DEFAULT '', sequence INTEGER DEFAULT 999)`,
  `CREATE TABLE IF NOT EXISTS timeline_events (id TEXT PRIMARY KEY, date TEXT DEFAULT '', title TEXT NOT NULL, description TEXT DEFAULT '', images TEXT DEFAULT '[]', link TEXT, sequence INTEGER DEFAULT 999)`,
  `CREATE TABLE IF NOT EXISTS page_sections (id TEXT PRIMARY KEY, title TEXT DEFAULT '', subtitle TEXT DEFAULT '', description TEXT DEFAULT '', image TEXT DEFAULT '', link TEXT DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS youtube_videos (id TEXT PRIMARY KEY, title TEXT NOT NULL, video_id TEXT NOT NULL, sequence INTEGER DEFAULT 999)`,
  `CREATE TABLE IF NOT EXISTS seen_on_features (id TEXT PRIMARY KEY, title TEXT NOT NULL, subtitle TEXT DEFAULT '', description TEXT DEFAULT '', image1 TEXT DEFAULT '', image2 TEXT DEFAULT '', link TEXT DEFAULT '', sequence INTEGER DEFAULT 999)`,
  `CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT, user_email TEXT NOT NULL, user_phone TEXT NOT NULL, razorpay_order_id TEXT UNIQUE NOT NULL, razorpay_payment_id TEXT, amount INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'Pending', shipping_address TEXT DEFAULT '{}', items TEXT DEFAULT '[]', created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_razorpay_order_id ON orders(razorpay_order_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at)`,
  `CREATE TABLE IF NOT EXISTS contact_inquiries (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT, subject TEXT DEFAULT 'General Inquiry', message TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS newsletter_subscribers (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS abandoned_carts (id TEXT PRIMARY KEY, email TEXT NOT NULL, phone TEXT, cart_state TEXT DEFAULT '[]', status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_abandoned_carts_email_status ON abandoned_carts(email, status)`,
  `CREATE TABLE IF NOT EXISTS analytics_events (id TEXT PRIMARY KEY, event_type TEXT NOT NULL, product_id TEXT, referrer TEXT, source TEXT DEFAULT 'Direct', created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_analytics_created_at ON analytics_events(created_at)`,
  `CREATE TABLE IF NOT EXISTS media_blobs (id TEXT PRIMARY KEY, filename TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL DEFAULT 0, chunk_count INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS media_chunks (media_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, data_base64 TEXT NOT NULL, PRIMARY KEY (media_id, chunk_index))`
];

let d1InitPromise: Promise<void> | null = null;
let d1Initialized = false;

export function safeJsonParse<T>(value: any, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value as T;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}

export async function getRawD1Binding(): Promise<D1Database | null> {
  try {
    // Avoid accessing Worker bindings during Next.js static generation
    if ((globalThis as any).__NEXT_DATA__?.nextExport) {
      return null;
    }

    const syncCtx = (globalThis as any)[CLOUDFLARE_CONTEXT_SYMBOL];
    if (syncCtx?.env?.DB) {
      return syncCtx.env.DB as D1Database;
    }

    const envDb = (process.env as any)?.DB;
    if (envDb && typeof envDb.prepare === 'function') {
      return envDb as D1Database;
    }
  } catch {
    // Expected during local build / next static pre-rendering when Worker context is absent
  }
  return null;
}

async function seedFromSnapshotIfEmpty(db: D1Database) {
  const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM products').first<{ cnt: number }>();
  if (countRow && Number(countRow.cnt) > 0) return;

  const snap = cmsSnapshot as any;
  const stmts: D1PreparedStatement[] = [];

  for (const p of snap.products || []) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO products (id, handle, title, description, price, compare_at_price, category, metal, collection, tags, images, specs, is_new, is_bespoke, is_price_on_request, in_stock, is_active, sequence)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(p.id),
          (p.handle || '').trim(),
          p.title || '',
          p.description || '',
          Number(p.price) || 0,
          p.compare_at_price ?? null,
          p.category || '',
          p.metal || '',
          p.collection || '',
          JSON.stringify(p.tags || []),
          JSON.stringify(p.images || []),
          JSON.stringify(p.specs || {}),
          p.is_new ? 1 : 0,
          p.is_bespoke ? 1 : 0,
          p.is_price_on_request ? 1 : 0,
          p.in_stock === false ? 0 : 1,
          p.is_active === false ? 0 : 1,
          Number(p.sequence) || 999
        )
    );
  }

  for (const c of snap.catalogues || []) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO catalogues (id, title, description, image, link, year, featured, sequence)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(c.id),
          c.title || '',
          c.description || '',
          c.image || '',
          c.link || '',
          c.year || '',
          c.featured ? 1 : 0,
          Number(c.sequence) || 999
        )
    );
  }

  for (const b of snap.blogs || []) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO blogs (id, publication, date, title, excerpt, image, link, sequence)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(b.id),
          b.publication || '',
          b.date || '',
          b.title || '',
          b.excerpt || '',
          b.image || '',
          b.link || '',
          Number(b.sequence) || 999
        )
    );
  }

  for (const t of snap.testimonials || []) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO testimonials (id, quote, author, location, image, sequence)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(t.id),
          t.quote || '',
          t.author || '',
          t.location || '',
          t.image || '',
          Number(t.sequence) || 999
        )
    );
  }

  for (const te of snap.timeline_events || []) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO timeline_events (id, date, title, description, images, link, sequence)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(te.id),
          te.date || '',
          te.title || '',
          te.description || '',
          JSON.stringify(te.images || []),
          te.link ?? null,
          Number(te.sequence) || 999
        )
    );
  }

  for (const ps of snap.page_sections || []) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO page_sections (id, title, subtitle, description, image, link)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(ps.id),
          ps.title || '',
          ps.subtitle || '',
          ps.description || '',
          ps.image || '',
          ps.link || ''
        )
    );
  }

  for (const y of snap.youtube_videos || []) {
    stmts.push(
      db
        .prepare(`INSERT OR IGNORE INTO youtube_videos (id, title, video_id, sequence) VALUES (?, ?, ?, ?)`)
        .bind(String(y.id), y.title || '', y.video_id || '', Number(y.sequence) || 999)
    );
  }

  for (const sf of snap.seen_on_features || []) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO seen_on_features (id, title, subtitle, description, image1, image2, link, sequence)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          String(sf.id),
          sf.title || '',
          sf.subtitle || '',
          sf.description || '',
          sf.image1 || '',
          sf.image2 || '',
          sf.link || '',
          Number(sf.sequence) || 999
        )
    );
  }

  // Execute in chunks of 40 statements to stay well below batch limits
  for (let i = 0; i < stmts.length; i += 40) {
    await db.batch(stmts.slice(i, i + 40));
  }
}

export async function getD1(): Promise<D1Database | null> {
  const db = await getRawD1Binding();
  if (!db) return null;

  if (!d1Initialized) {
    if (!d1InitPromise) {
      d1InitPromise = (async () => {
        try {
          const tableCheck = await db
            .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='products'")
            .first();
          if (!tableCheck) {
            await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
          }
          await seedFromSnapshotIfEmpty(db);
          d1Initialized = true;
        } catch (err) {
          console.error('Failed to auto-initialize Cloudflare D1:', err);
          d1InitPromise = null;
          throw err;
        }
      })();
    }
    await d1InitPromise;
  }

  return db;
}

export async function requireD1(): Promise<D1Database> {
  const db = await getD1();
  if (!db) {
    throw new Error('Cloudflare D1 database binding (DB) is not configured on this Worker.');
  }
  return db;
}

export function mapProductRow(row: any) {
  return {
    id: row.id,
    handle: (row.handle || '').trim(),
    title: row.title || '',
    description: row.description || '',
    price: Number(row.price) || 0,
    compare_at_price: row.compare_at_price ?? null,
    category: row.category || '',
    metal: row.metal || '',
    collection: row.collection || '',
    tags: safeJsonParse<string[]>(row.tags, []),
    images: safeJsonParse<string[]>(row.images, []),
    specs: safeJsonParse<Record<string, any>>(row.specs, {}),
    is_new: Boolean(row.is_new),
    is_bespoke: Boolean(row.is_bespoke),
    is_price_on_request: Boolean(row.is_price_on_request),
    in_stock: row.in_stock === 0 ? false : true,
    is_active: row.is_active === 0 ? false : true,
    sequence: Number(row.sequence) || 999,
  };
}

export function mapOrderRow(row: any) {
  return {
    id: row.id,
    user_id: row.user_id ?? null,
    user_email: row.user_email || '',
    user_phone: row.user_phone || '',
    razorpay_order_id: row.razorpay_order_id || '',
    razorpay_payment_id: row.razorpay_payment_id ?? null,
    amount: Number(row.amount) || 0,
    status: row.status || 'Pending',
    shipping_address: safeJsonParse<Record<string, any>>(row.shipping_address, {}),
    items: safeJsonParse<any[]>(row.items, []),
    created_at: row.created_at || new Date().toISOString(),
  };
}

export function generateId(prefix = ''): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}${Date.now()}_${rand}`;
}
