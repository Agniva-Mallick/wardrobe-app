import { supabase } from '@/lib/supabase/client';
import { PHOTO_CONFIG } from './config';
import type { PhotoStore } from './types';

/** Private bucket created in supabase/migrations/…_storage.sql (1 MiB, WebP/JPEG only). */
const BUCKET = 'closet';

export const supabasePhotoStore: PhotoStore = {
  async upload(path, blob) {
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: String(PHOTO_CONFIG.cacheControlSeconds),
      upsert: false,
    });
    if (error) throw error;
  },

  async remove(paths) {
    if (paths.length === 0) return;
    const { error } = await supabase.storage.from(BUCKET).remove([...paths]);
    if (error) throw error;
  },

  async signUrls(paths, expiresInSeconds) {
    if (paths.length === 0) return new Map();
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls([...paths], expiresInSeconds);
    if (error) throw error;
    const urls = new Map<string, string>();
    for (const entry of data) {
      if (entry.path && entry.signedUrl && !entry.error) urls.set(entry.path, entry.signedUrl);
    }
    return urls;
  },
};
