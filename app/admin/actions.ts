'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireD1, mapProductRow, safeJsonParse } from '@/lib/d1';
import { saveUpload } from '@/lib/upload';

// --- PRODUCTS ---
export async function updateProductInventory(id: string, stock: number, isMadeToOrder?: boolean) {
  try {
    const d1 = await requireD1();
    const row = await d1.prepare('SELECT specs, in_stock FROM products WHERE id = ?').bind(id).first();
    const existingSpecs = safeJsonParse<Record<string, any>>(row?.specs, {});

    const updatedSpecs = {
      ...existingSpecs,
      stock: Number(stock) >= 0 ? Number(stock) : 0,
      ...(typeof isMadeToOrder === 'boolean' ? { isMadeToOrder } : {})
    };

    const willBeInStock = (updatedSpecs.stock > 0) || Boolean(updatedSpecs.isMadeToOrder);

    await d1
      .prepare('UPDATE products SET specs = ?, in_stock = ? WHERE id = ?')
      .bind(JSON.stringify(updatedSpecs), willBeInStock ? 1 : 0, id)
      .run();

    revalidatePath('/admin/products');
    revalidatePath('/category/[category]');
    revalidatePath('/collections');
    revalidatePath('/');
    return { success: true };
  } catch (error: any) {
    console.error("Failed to update product inventory:", error);
    return { success: false, error: error.message };
  }
}

export async function deleteProduct(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
  revalidatePath('/admin/products');
  revalidatePath('/category/[category]');
  revalidatePath('/collections');
  revalidatePath('/');
  return { success: true };
}

export async function removeOptionFromGlobal(field: string, optionToRemove: string) {
  if (!['metal', 'category', 'collection'].includes(field)) {
    return { success: false };
  }
  const d1 = await requireD1();
  const res = await d1.prepare('SELECT id, metal, category, collection FROM products').all();
  const products = res.results || [];

  const stmts = [];
  for (const p of products) {
    let changed = false;
    let newValue = p[field] || '';

    if (field === 'metal') {
      const arr = newValue.split(',').map((s: string) => s.trim()).filter(Boolean);
      if (arr.includes(optionToRemove)) {
        newValue = arr.filter((x: string) => x !== optionToRemove).join(', ');
        changed = true;
      }
    } else {
      if (newValue.trim() === optionToRemove.trim()) {
        newValue = '';
        changed = true;
      }
    }

    if (changed) {
      stmts.push(d1.prepare(`UPDATE products SET ${field} = ? WHERE id = ?`).bind(newValue, p.id));
    }
  }

  for (let i = 0; i < stmts.length; i += 40) {
    await d1.batch(stmts.slice(i, i + 40));
  }

  revalidatePath('/admin/products');
  revalidatePath('/category/[category]');
  revalidatePath('/collections');
  revalidatePath('/');
  return { success: true };
}

export async function saveProduct(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  const imageInputs = formData.get('images') as string;
  let parsedImages = imageInputs ? imageInputs.split(',').map(s => s.trim()).filter(Boolean) : [];

  const files: File[] = [];
  const multiFiles = formData.getAll('imageFiles');
  if (multiFiles && multiFiles.length > 0) {
    multiFiles.forEach(f => files.push(f as File));
  } else {
    const singleFile = formData.get('imageFiles');
    if (singleFile) files.push(singleFile as File);
  }

  const uploadedUrls: string[] = [];
  for (const file of files) {
    if (file && typeof file.size === 'number' && file.size > 0 && file.name && file.name !== 'undefined') {
      const url = await saveUpload(file);
      uploadedUrls.push(url);
    }
  }

  if (uploadedUrls.length > 0) {
    parsedImages = [...uploadedUrls, ...parsedImages];
  }

  const submittedTags = formData.get('tags') ? (formData.get('tags') as string).split(',').map(t => t.trim()).filter(Boolean) : [];
  const isActive = formData.get('isActive') === 'on';
  if (!isActive) {
    if (!submittedTags.includes('_HIDDEN')) submittedTags.push('_HIDDEN');
  } else {
    const idx = submittedTags.indexOf('_HIDDEN');
    if (idx > -1) submittedTags.splice(idx, 1);
  }

  const rawStock = formData.get('stock');
  const stock = rawStock !== null && rawStock !== '' ? Math.max(0, parseInt(rawStock as string, 10)) : 1;
  const isMadeToOrder = formData.get('isMadeToOrder') === 'on';
  const leadTime = (formData.get('leadTime') as string || '2–3 weeks').trim();
  const inStock = stock > 0 || isMadeToOrder;

  const productId = id || Date.now().toString();
  const handle = ((formData.get('handle') as string) || Date.now().toString()).trim();
  const specs = {
    purity: formData.get('purity') as string || '',
    weight: formData.get('weight') as string || '',
    dimensions: formData.get('dimensions') as string || '',
    gemstones: formData.get('gemstones') as string || '',
    careInstructions: formData.get('careInstructions') as string || '',
    customSpecs: formData.get('customSpecs') as string || '',
    stock,
    isMadeToOrder,
    leadTime
  };

  let existingBespoke = 0;
  let existingCompareAt: number | null = null;
  if (id) {
    const prev = await d1.prepare('SELECT is_bespoke, compare_at_price FROM products WHERE id = ?').bind(id).first();
    if (prev) {
      existingBespoke = Number(prev.is_bespoke) || 0;
      existingCompareAt = prev.compare_at_price ?? null;
    }
  }

  await d1
    .prepare(
      `INSERT INTO products (id, handle, title, description, price, compare_at_price, category, metal, collection, tags, images, specs, is_new, is_bespoke, is_price_on_request, in_stock, is_active, sequence)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         handle=excluded.handle,
         title=excluded.title,
         description=excluded.description,
         price=excluded.price,
         category=excluded.category,
         metal=excluded.metal,
         collection=excluded.collection,
         tags=excluded.tags,
         images=excluded.images,
         specs=excluded.specs,
         is_new=excluded.is_new,
         is_price_on_request=excluded.is_price_on_request,
         in_stock=excluded.in_stock,
         is_active=excluded.is_active,
         sequence=excluded.sequence`
    )
    .bind(
      productId,
      handle,
      formData.get('title') as string,
      formData.get('description') as string || '',
      Number(formData.get('price')) || 0,
      existingCompareAt,
      formData.get('category') as string || '',
      formData.get('metal') as string || '',
      formData.get('collection') as string || '',
      JSON.stringify(submittedTags),
      JSON.stringify(parsedImages),
      JSON.stringify(specs),
      formData.get('isNew') === 'on' ? 1 : 0,
      existingBespoke,
      formData.get('isPriceOnRequest') === 'on' ? 1 : 0,
      inStock ? 1 : 0,
      isActive ? 1 : 0,
      formData.get('sequence') ? parseInt(formData.get('sequence') as string, 10) : 999
    )
    .run();

  revalidatePath('/admin/products');
  revalidatePath('/category/[category]');
  revalidatePath('/collections');
  revalidatePath('/');
  revalidatePath('/product/' + handle);
  redirect('/admin/products');
}

// --- CATALOGUES ---
export async function deleteCatalogue(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM catalogues WHERE id = ?').bind(id).run();
  revalidatePath('/admin/catalogues');
  revalidatePath('/collections');
  revalidatePath('/');
  return { success: true };
}

export async function saveCatalogue(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  const imageFile = formData.get('imageFile') as File | null;
  let finalImageUrl = formData.get('image') as string;
  if (imageFile && imageFile.size > 0) {
    finalImageUrl = await saveUpload(imageFile);
  }

  await d1
    .prepare(
      `INSERT INTO catalogues (id, title, description, image, link, year, featured, sequence)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title, description=excluded.description, image=excluded.image,
         link=excluded.link, year=excluded.year, featured=excluded.featured, sequence=excluded.sequence`
    )
    .bind(
      id || Date.now().toString(),
      formData.get('title') as string,
      formData.get('description') as string || '',
      finalImageUrl || '',
      formData.get('link') as string || '',
      formData.get('year') as string || '',
      formData.get('featured') === 'on' ? 1 : 0,
      formData.get('sequence') ? parseInt(formData.get('sequence') as string, 10) : 999
    )
    .run();

  revalidatePath('/admin/catalogues');
  revalidatePath('/collections');
  revalidatePath('/');
  redirect('/admin/catalogues');
}

// --- BLOGS ---
export async function deleteBlog(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM blogs WHERE id = ?').bind(id).run();
  revalidatePath('/admin/blogs');
  revalidatePath('/pages/whats-new');
  revalidatePath('/');
  return { success: true };
}

export async function saveBlog(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  const imageFile = formData.get('imageFile') as File | null;
  let finalImageUrl = formData.get('image') as string;
  if (imageFile && imageFile.size > 0) {
    finalImageUrl = await saveUpload(imageFile);
  }

  const linkVal = (formData.get('link') as string) || '';
  const excerptVal = (formData.get('excerpt') as string || '') + '|||' + linkVal;

  await d1
    .prepare(
      `INSERT INTO blogs (id, publication, date, title, excerpt, image, link, sequence)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         publication=excluded.publication, date=excluded.date, title=excluded.title,
         excerpt=excluded.excerpt, image=excluded.image, link=excluded.link, sequence=excluded.sequence`
    )
    .bind(
      id || Date.now().toString(),
      formData.get('publication') as string || '',
      formData.get('date') as string || '',
      formData.get('title') as string,
      excerptVal,
      finalImageUrl || '',
      linkVal,
      formData.get('sequence') ? parseInt(formData.get('sequence') as string, 10) : 999
    )
    .run();

  revalidatePath('/admin/blogs');
  revalidatePath('/pages/whats-new');
  revalidatePath('/');
  redirect('/admin/blogs');
}

// --- TESTIMONIALS ---
export async function deleteTestimonial(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM testimonials WHERE id = ?').bind(id).run();
  revalidatePath('/admin/testimonials');
  revalidatePath('/');
  return { success: true };
}

export async function deleteInquiry(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM contact_inquiries WHERE id = ?').bind(id).run();
  revalidatePath('/admin/inquiries');
  return { success: true };
}

export async function saveTestimonial(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  const imageFile = formData.get('imageFile') as File | null;
  let finalImageUrl = formData.get('image') as string;
  if (imageFile && imageFile.size > 0) {
    finalImageUrl = await saveUpload(imageFile);
  }

  await d1
    .prepare(
      `INSERT INTO testimonials (id, quote, author, location, image, sequence)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         quote=excluded.quote, author=excluded.author, location=excluded.location,
         image=excluded.image, sequence=excluded.sequence`
    )
    .bind(
      id || Date.now().toString(),
      formData.get('quote') as string || '',
      formData.get('author') as string,
      formData.get('location') as string || '',
      finalImageUrl || '',
      formData.get('sequence') ? parseInt(formData.get('sequence') as string, 10) : 999
    )
    .run();

  revalidatePath('/admin/testimonials');
  revalidatePath('/');
  redirect('/admin/testimonials');
}

// --- TIMELINE EVENTS ---
export async function deleteTimelineEvent(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM timeline_events WHERE id = ?').bind(id).run();
  revalidatePath('/admin/timeline');
  revalidatePath('/timeline');
  revalidatePath('/');
  return { success: true };
}

export async function saveTimelineEvent(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  const imageInputs = formData.get('images') as string;
  let parsedImages = imageInputs ? imageInputs.split(',').map(s => s.trim()).filter(Boolean) : [];

  const files: File[] = [];
  const multiFiles = formData.getAll('imageFiles');
  if (multiFiles && multiFiles.length > 0) {
    multiFiles.forEach(f => files.push(f as File));
  } else {
    const singleFile = formData.get('imageFiles');
    if (singleFile) files.push(singleFile as File);
  }

  const uploadedUrls: string[] = [];
  for (const file of files) {
    if (file && typeof file.size === 'number' && file.size > 0 && file.name && file.name !== 'undefined') {
      const uploadedUrl = await saveUpload(file);
      uploadedUrls.push(uploadedUrl);
    }
  }

  if (uploadedUrls.length > 0) {
    parsedImages = [...uploadedUrls, ...parsedImages];
  }

  await d1
    .prepare(
      `INSERT INTO timeline_events (id, date, title, description, images, link, sequence)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         date=excluded.date, title=excluded.title, description=excluded.description,
         images=excluded.images, link=excluded.link, sequence=excluded.sequence`
    )
    .bind(
      id || Date.now().toString(),
      formData.get('date') as string || '',
      formData.get('title') as string,
      formData.get('description') as string || '',
      JSON.stringify(parsedImages),
      (formData.get('link') as string) || null,
      formData.get('sequence') ? parseInt(formData.get('sequence') as string, 10) : 999
    )
    .run();

  revalidatePath('/admin/timeline');
  revalidatePath('/timeline');
  revalidatePath('/');
  redirect('/admin/timeline');
}

// --- YOUTUBE VIDEOS ---
export async function deleteYoutubeVideo(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM youtube_videos WHERE id = ?').bind(id).run();
  revalidatePath('/admin/blogs');
  revalidatePath('/pages/whats-new');
  return { success: true };
}

export async function saveYoutubeVideo(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  await d1
    .prepare(
      `INSERT INTO youtube_videos (id, title, video_id, sequence)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title, video_id=excluded.video_id, sequence=excluded.sequence`
    )
    .bind(
      id || Date.now().toString(),
      formData.get('title') as string,
      formData.get('video_id') as string,
      formData.get('sequence') ? parseInt(formData.get('sequence') as string, 10) : 999
    )
    .run();

  revalidatePath('/admin/blogs');
  revalidatePath('/pages/whats-new');
  redirect('/admin/blogs');
}

// --- SEEN ON FEATURES ---
export async function deleteSeenOnFeature(id: string) {
  const d1 = await requireD1();
  await d1.prepare('DELETE FROM seen_on_features WHERE id = ?').bind(id).run();
  revalidatePath('/admin/blogs');
  revalidatePath('/pages/whats-new');
  revalidatePath('/pages/seen-on/[id]');
  revalidatePath('/');
  return { success: true, error: null };
}

export async function saveSeenOnFeature(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  const existingInputs = formData.get('existing_images') as string;
  let parsedImages = existingInputs ? existingInputs.split(',').map(s => s.trim()).filter(Boolean) : [];

  const files: File[] = [];
  const multiFiles = formData.getAll('imageFiles');
  if (multiFiles && multiFiles.length > 0) {
    multiFiles.forEach(f => files.push(f as File));
  }

  const uploadedUrls: string[] = [];
  try {
    for (const file of files) {
      if (file && typeof file.size === 'number' && file.size > 0 && file.name && file.name !== 'undefined') {
        const uploadedUrl = await saveUpload(file);
        uploadedUrls.push(uploadedUrl);
      }
    }
  } catch (err: any) {
    return { success: false, error: err.message || 'File upload failed due to size limits.' };
  }

  if (uploadedUrls.length > 0) {
    parsedImages = [...parsedImages, ...uploadedUrls];
  }

  try {
    await d1
      .prepare(
        `INSERT INTO seen_on_features (id, title, subtitle, description, image1, image2, link, sequence)
         VALUES (?, ?, ?, ?, ?, '', ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title=excluded.title, subtitle=excluded.subtitle, description=excluded.description,
           image1=excluded.image1, image2='', link=excluded.link, sequence=excluded.sequence`
      )
      .bind(
        id || Date.now().toString(),
        formData.get('title') as string || '',
        formData.get('subtitle') as string || '',
        formData.get('description') as string || '',
        parsedImages.join(','),
        formData.get('link') as string || '',
        formData.get('sequence') ? parseInt(formData.get('sequence') as string, 10) : 999
      )
      .run();
  } catch (err: any) {
    return { success: false, error: err.message };
  }

  revalidatePath('/admin/blogs');
  revalidatePath('/pages/whats-new');
  revalidatePath('/pages/seen-on/[id]');
  revalidatePath('/');
  return { success: true, error: null };
}

// --- GLOBAL QUICK ACTIONS ---
export async function updateSequence(collection: string, id: string, sequence: number) {
  const tableMap: Record<string, string> = {
    products: 'products',
    catalogues: 'catalogues',
    blogs: 'blogs',
    testimonials: 'testimonials',
    timelineEvents: 'timeline_events',
    youtubeVideos: 'youtube_videos',
    seenOnFeatures: 'seen_on_features'
  };
  const table = tableMap[collection];
  if (!table) return;

  const d1 = await requireD1();
  await d1.prepare(`UPDATE ${table} SET sequence = ? WHERE id = ?`).bind(sequence, id).run();

  if (collection === 'products') {
    revalidatePath('/admin/products');
    revalidatePath('/category/[category]');
    revalidatePath('/collections');
    revalidatePath('/');
  } else if (collection === 'catalogues') {
    revalidatePath('/admin/catalogues');
    revalidatePath('/collections');
    revalidatePath('/');
  } else if (collection === 'blogs' || collection === 'youtubeVideos' || collection === 'seenOnFeatures') {
    revalidatePath('/admin/blogs');
    revalidatePath('/pages/whats-new');
    revalidatePath('/');
  } else if (collection === 'testimonials') {
    revalidatePath('/admin/testimonials');
    revalidatePath('/');
  } else if (collection === 'timelineEvents') {
    revalidatePath('/admin/timeline');
    revalidatePath('/timeline');
    revalidatePath('/');
  }
}

// --- PAGE SECTIONS ---
export async function savePageSection(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;

  const imageFile = formData.get('imageFile') as File | null;
  let finalImageUrl = formData.get('image') as string;
  if (imageFile && imageFile.size > 0) {
    finalImageUrl = await saveUpload(imageFile);
  }

  await d1
    .prepare(
      `INSERT INTO page_sections (id, title, subtitle, description, image, link)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title, subtitle=excluded.subtitle, description=excluded.description,
         image=excluded.image, link=excluded.link`
    )
    .bind(
      id,
      formData.get('title') as string || '',
      formData.get('subtitle') as string || '',
      formData.get('description') as string || '',
      finalImageUrl || '',
      formData.get('link') as string || ''
    )
    .run();

  revalidatePath('/admin/blogs');
  revalidatePath('/press');
  redirect('/admin/blogs');
}

// --- BANNER MANAGEMENT ---
export async function saveBannerSection(formData: FormData) {
  const d1 = await requireD1();
  const id = formData.get('id') as string;
  const mediaType = formData.get('mediaType') as string | null;

  const imageFile = formData.get('imageFile') as File | null;
  let finalImageUrl = (formData.get('image') as string) || '';
  if (imageFile && imageFile.size > 0) {
    finalImageUrl = await saveUpload(imageFile);
  }

  const videoFile = formData.get('videoFile') as File | null;
  let finalLink = (formData.get('link') as string) || '';
  if (videoFile && videoFile.size > 0) {
    finalLink = await saveUpload(videoFile);
  }

  if (mediaType === 'image') {
    finalLink = '';
  }

  const formatMediaUrl = (url: string) => {
    if (!url) return '';
    const fileIdMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileIdMatch && fileIdMatch[1]) {
      return `https://drive.google.com/uc?export=download&id=${fileIdMatch[1]}`;
    }
    const openIdMatch = url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
    if (openIdMatch && openIdMatch[1]) {
      return `https://drive.google.com/uc?export=download&id=${openIdMatch[1]}`;
    }
    return url;
  };

  await d1
    .prepare(
      `INSERT INTO page_sections (id, title, subtitle, description, image, link)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title, subtitle=excluded.subtitle, description=excluded.description,
         image=excluded.image, link=excluded.link`
    )
    .bind(
      id,
      (formData.get('title') as string) || '',
      (formData.get('subtitle') as string) || '',
      (formData.get('description') as string) || '',
      formatMediaUrl(finalImageUrl),
      formatMediaUrl(finalLink)
    )
    .run();

  revalidatePath('/admin/banners');
  revalidatePath('/about');
  revalidatePath('/collections');
  revalidatePath('/category/all-products');
  revalidatePath('/press');
  revalidatePath('/contact');
  revalidatePath('/');
  redirect('/admin/banners?success=true');
}

// --- COUPON MANAGEMENT ---
export async function saveCoupon(formData: FormData) {
  const d1 = await requireD1();
  const rawCode = (formData.get('code') as string || '').trim().toUpperCase();
  if (!rawCode) throw new Error('Coupon code is required');

  const discountType = (formData.get('discountType') as string) || 'PERCENTAGE';
  const discountValue = (formData.get('discountValue') as string) || '10';
  const minOrder = (formData.get('minOrder') as string) || '0';
  const status = (formData.get('status') as string) || 'active';
  const appliesTo = (formData.get('appliesTo') as string) || 'ALL';
  const applicableProducts = formData.getAll('applicableProducts').map(v => String(v));

  const couponId = `coupon_${rawCode}`;
  const metadata = JSON.stringify({
    minOrder: Number(minOrder) || 0,
    appliesTo,
    applicableProducts,
    updatedAt: new Date().toISOString()
  });

  await d1
    .prepare(
      `INSERT INTO page_sections (id, title, subtitle, description, link, image)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title=excluded.title, subtitle=excluded.subtitle, description=excluded.description,
         link=excluded.link, image=excluded.image`
    )
    .bind(couponId, rawCode, discountType, discountValue, status, metadata)
    .run();

  revalidatePath('/admin/coupons');
  revalidatePath('/cart');
  redirect('/admin/coupons?success=true');
}

export async function deleteCoupon(code: string) {
  const d1 = await requireD1();
  const couponId = code.startsWith('coupon_') ? code : `coupon_${code.trim().toUpperCase()}`;
  await d1.prepare('DELETE FROM page_sections WHERE id = ?').bind(couponId).run();
  revalidatePath('/admin/coupons');
  revalidatePath('/cart');
  return { success: true };
}

export async function toggleCouponStatus(code: string, currentStatus: string) {
  const d1 = await requireD1();
  const couponId = code.startsWith('coupon_') ? code : `coupon_${code.trim().toUpperCase()}`;
  const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
  await d1.prepare('UPDATE page_sections SET link = ? WHERE id = ?').bind(newStatus, couponId).run();
  revalidatePath('/admin/coupons');
  revalidatePath('/cart');
  return { success: true };
}
