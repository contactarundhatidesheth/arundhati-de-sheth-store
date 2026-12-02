-- Cloudflare D1 Schema for Arundhati De-Sheth Jewellery Storefront

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  price REAL NOT NULL DEFAULT 0,
  compare_at_price REAL,
  category TEXT DEFAULT '',
  metal TEXT DEFAULT '',
  collection TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',
  images TEXT DEFAULT '[]',
  specs TEXT DEFAULT '{}',
  is_new INTEGER DEFAULT 0,
  is_bespoke INTEGER DEFAULT 0,
  is_price_on_request INTEGER DEFAULT 0,
  in_stock INTEGER DEFAULT 1,
  is_active INTEGER DEFAULT 1,
  sequence INTEGER DEFAULT 999
);

CREATE INDEX IF NOT EXISTS idx_products_handle ON products(handle);
CREATE INDEX IF NOT EXISTS idx_products_sequence ON products(sequence);

CREATE TABLE IF NOT EXISTS catalogues (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  image TEXT DEFAULT '',
  link TEXT DEFAULT '',
  year TEXT DEFAULT '',
  featured INTEGER DEFAULT 0,
  sequence INTEGER DEFAULT 999
);

CREATE TABLE IF NOT EXISTS blogs (
  id TEXT PRIMARY KEY,
  publication TEXT DEFAULT '',
  date TEXT DEFAULT '',
  title TEXT NOT NULL,
  excerpt TEXT DEFAULT '',
  image TEXT DEFAULT '',
  link TEXT DEFAULT '',
  sequence INTEGER DEFAULT 999
);

CREATE TABLE IF NOT EXISTS testimonials (
  id TEXT PRIMARY KEY,
  quote TEXT DEFAULT '',
  author TEXT NOT NULL,
  location TEXT DEFAULT '',
  image TEXT DEFAULT '',
  sequence INTEGER DEFAULT 999
);

CREATE TABLE IF NOT EXISTS timeline_events (
  id TEXT PRIMARY KEY,
  date TEXT DEFAULT '',
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  images TEXT DEFAULT '[]',
  link TEXT,
  sequence INTEGER DEFAULT 999
);

CREATE TABLE IF NOT EXISTS page_sections (
  id TEXT PRIMARY KEY,
  title TEXT DEFAULT '',
  subtitle TEXT DEFAULT '',
  description TEXT DEFAULT '',
  image TEXT DEFAULT '',
  link TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS youtube_videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  video_id TEXT NOT NULL,
  sequence INTEGER DEFAULT 999
);

CREATE TABLE IF NOT EXISTS seen_on_features (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  description TEXT DEFAULT '',
  image1 TEXT DEFAULT '',
  image2 TEXT DEFAULT '',
  link TEXT DEFAULT '',
  sequence INTEGER DEFAULT 999
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_email TEXT NOT NULL,
  user_phone TEXT NOT NULL,
  razorpay_order_id TEXT UNIQUE NOT NULL,
  razorpay_payment_id TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  shipping_address TEXT DEFAULT '{}',
  items TEXT DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_razorpay_order_id ON orders(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);

CREATE TABLE IF NOT EXISTS contact_inquiries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  subject TEXT DEFAULT 'General Inquiry',
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS abandoned_carts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  phone TEXT,
  cart_state TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_abandoned_carts_email_status ON abandoned_carts(email, status);

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  product_id TEXT,
  referrer TEXT,
  source TEXT DEFAULT 'Direct',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_analytics_created_at ON analytics_events(created_at);

CREATE TABLE IF NOT EXISTS media_blobs (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  chunk_count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_chunks (
  media_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data_base64 TEXT NOT NULL,
  PRIMARY KEY (media_id, chunk_index)
);
