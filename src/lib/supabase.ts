import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = import.meta.env as Record<string, string | undefined>;

const supabaseUrl = (env.VITE_SUPABASE_URL || '')
  .trim()
  .replace(/\.+$/, '')
  .replace(/\/+$/, '');
const supabaseAnonKey = (
  env.VITE_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export const RECEIPTS_BUCKET = 'receipts';
export const MAX_RECEIPT_FILE_SIZE = 10 * 1024 * 1024; // 10MB
export const ALLOWED_RECEIPT_TYPES = [
  'image/jpeg',
  'image/png',
  'application/pdf',
] as const;

export function buildReceiptStoragePath(fileName: string, date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const extMatch = fileName.toLowerCase().match(/\.(jpg|jpeg|png|pdf)$/);
  const ext = extMatch ? extMatch[1].replace('jpeg', 'jpg') : 'jpg';
  const rand = Math.random().toString(36).slice(2, 6);
  const ts = Date.now().toString().slice(-4);
  return `${year}/${month}/rcpt_${ts}${rand}.${ext}`;
}

export async function createReceiptSignedUrl(
  receiptPath: string | null,
  expiresInSeconds = 3600
): Promise<string | null> {
  if (!supabase || !receiptPath) {
    return null;
  }
  const normalizedPath = receiptPath.startsWith(`${RECEIPTS_BUCKET}/`)
    ? receiptPath.slice(RECEIPTS_BUCKET.length + 1)
    : receiptPath;

  const { data, error } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .createSignedUrl(normalizedPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    return null;
  }
  return data.signedUrl;
}
