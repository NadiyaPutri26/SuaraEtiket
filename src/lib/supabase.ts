import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import {
  formatFrekuensi,
  type AturanPakai,
  type BahasaKode,
  type Etiket,
  type EtiketDetail,
  type Faskes,
  type Obat,
  type PharmacistProfile,
  type WaktuMakan,
} from '../types';

const AUDIO_BUCKET = 'audio';
const ETIKET_COLUMNS =
  'token, faskes_id, obat_id, aturan_id, bahasa, verified_by_pharmacist, verified_at, dibuat_oleh, aktif, created_at';

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

// Memakai PKCE flow agar Google OAuth redirect memakai ?code= dan tidak mengganggu hash routing (#/...)
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

function requireClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Koneksi Supabase belum dikonfigurasi. Atur VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY terlebih dahulu.'
    );
  }
  return supabase;
}

export function generateRandomToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// ---------- Autentikasi Supabase (Email & Google OAuth) ----------
export async function getCurrentSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) return null;
  return data.session;
}

export function formatAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('email not confirmed')) {
    return 'Email belum dikonfirmasi. Silakan cek kotak masuk atau folder spam email Anda, lalu klik tautan konfirmasi sebelum masuk.';
  }
  if (lower.includes('unsupported provider') || lower.includes('provider is not enabled')) {
    return 'Login Google belum diaktifkan pada proyek Supabase Anda (buka Supabase Dashboard → Authentication → Providers → Google).';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Email atau kata sandi tidak sesuai. Periksa kembali lalu coba lagi.';
  }
  if (lower.includes('user already registered')) {
    return 'Email ini sudah terdaftar. Silakan pindah ke tab Masuk.';
  }
  if (lower.includes('rate limit')) {
    return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba kembali.';
  }
  return rawMessage;
}

export async function signInPharmacist(email: string, password: string): Promise<Session> {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    throw new Error(formatAuthError(error?.message || 'Email atau kata sandi apoteker tidak sesuai.'));
  }
  return data.session;
}

export async function signUpPharmacist(
  email: string,
  password: string,
  namaApoteker?: string
): Promise<{ session: Session | null; needsEmailConfirmation: boolean }> {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: namaApoteker?.trim()
      ? {
          data: {
            nama_apoteker: namaApoteker.trim(),
          },
        }
      : undefined,
  });
  if (error) {
    throw new Error(formatAuthError(error.message || 'Gagal mendaftarkan akun apoteker.'));
  }
  return {
    session: data.session,
    needsEmailConfirmation: !data.session,
  };
}

export async function resendConfirmationEmail(email: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.resend({
    type: 'signup',
    email,
  });
  if (error) {
    throw new Error(formatAuthError(error.message || 'Gagal mengirim ulang email konfirmasi.'));
  }
}

export async function signInWithGoogleOAuth(): Promise<void> {
  const client = requireClient();
  const redirectTo = `${window.location.origin}/#/apoteker`;
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw new Error(
      formatAuthError(
        error.message ||
          'Gagal membuka login Google. Pastikan provider Google sudah diaktifkan di Supabase Authentication.'
      )
    );
  }
}

export async function signOutPharmacist(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function fetchPharmacistProfile(userId: string): Promise<PharmacistProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, nama_apoteker, email, peran, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data as PharmacistProfile;
}

// ---------- Normalisasi Baris PostgreSQL ----------
function normalizeWaktuMakan(value: unknown): WaktuMakan {
  const normalized = String(value ?? '').trim().toLowerCase();
  if (normalized === 'sebelum') return 'sebelum';
  if (normalized === 'saat') return 'saat';
  return 'sesudah';
}

function normalizeObatRow(row: Record<string, unknown>): Obat {
  return {
    id: String(row.id ?? ''),
    nama: String(row.nama ?? ''),
    dosis: String(row.dosis ?? ''),
    bentuk: String(row.bentuk ?? ''),
    aktif: row.aktif !== false,
    audio_id_url: row.audio_id_url ? String(row.audio_id_url) : null,
    audio_jv_url: row.audio_jv_url ? String(row.audio_jv_url) : null,
    audio_su_url: row.audio_su_url ? String(row.audio_su_url) : null,
    audio_mad_url: row.audio_mad_url ? String(row.audio_mad_url) : null,
    created_at: row.created_at ? String(row.created_at) : undefined,
  };
}

function normalizeAturanRow(row: Record<string, unknown>): AturanPakai {
  return {
    id: String(row.id ?? ''),
    teks_id: String(row.teks_id ?? ''),
    teks_jv: String(row.teks_jv ?? ''),
    teks_su: String(row.teks_su ?? ''),
    teks_mad: String(row.teks_mad ?? ''),
    frekuensi: formatFrekuensi(row.frekuensi as string | number | null | undefined),
    waktu_makan: normalizeWaktuMakan(row.waktu_makan),
    catatan: row.catatan ? String(row.catatan) : '',
    aktif: row.aktif !== false,
    audio_id_url: row.audio_id_url ? String(row.audio_id_url) : null,
    audio_jv_url: row.audio_jv_url ? String(row.audio_jv_url) : null,
    audio_su_url: row.audio_su_url ? String(row.audio_su_url) : null,
    audio_mad_url: row.audio_mad_url ? String(row.audio_mad_url) : null,
    created_at: row.created_at ? String(row.created_at) : undefined,
  };
}

// ---------- Katalog Master (READ dari Supabase PostgreSQL) ----------
export async function fetchMasterData(includeInactive = false): Promise<{
  faskes: Faskes[];
  obat: Obat[];
  aturan: AturanPakai[];
  error?: string;
}> {
  if (!supabase) {
    return {
      faskes: [],
      obat: [],
      aturan: [],
      error: 'Koneksi Supabase belum dikonfigurasi.',
    };
  }

  try {
    const fResPromise = supabase
      .from('faskes')
      .select('id, nama, kode_faskes, created_at')
      .order('id');

    let oQuery = supabase
      .from('obat')
      .select(
        'id, nama, dosis, bentuk, aktif, audio_id_url, audio_jv_url, audio_su_url, audio_mad_url, created_at'
      )
      .order('id');
    if (!includeInactive) oQuery = oQuery.eq('aktif', true);

    let aQuery = supabase
      .from('aturan_pakai')
      .select(
        'id, teks_id, teks_jv, teks_su, teks_mad, frekuensi, waktu_makan, catatan, aktif, audio_id_url, audio_jv_url, audio_su_url, audio_mad_url, created_at'
      )
      .order('id');
    if (!includeInactive) aQuery = aQuery.eq('aktif', true);

    const [fRes, oRes, aRes] = await Promise.all([fResPromise, oQuery, aQuery]);

    let obatRows: Array<Record<string, unknown>> = [];
    let aturanRows: Array<Record<string, unknown>> = [];

    if (oRes.error && oRes.error.message.toLowerCase().includes('audio_')) {
      let oFallback = supabase
        .from('obat')
        .select('id, nama, dosis, bentuk, aktif, audio_jv_url, audio_su_url, audio_mad_url, created_at')
        .order('id');
      if (!includeInactive) oFallback = oFallback.eq('aktif', true);
      const fb = await oFallback;
      if (fb.error && fb.error.message.toLowerCase().includes('audio_')) {
        let oBasic = supabase
          .from('obat')
          .select('id, nama, dosis, bentuk, aktif, created_at')
          .order('id');
        if (!includeInactive) oBasic = oBasic.eq('aktif', true);
        const fb2 = await oBasic;
        if (fb2.error) throw fb2.error;
        obatRows = (fb2.data as Array<Record<string, unknown>>) || [];
      } else {
        if (fb.error) throw fb.error;
        obatRows = (fb.data as Array<Record<string, unknown>>) || [];
      }
    } else {
      if (oRes.error) throw oRes.error;
      obatRows = (oRes.data as Array<Record<string, unknown>>) || [];
    }

    if (
      aRes.error &&
      (aRes.error.message.toLowerCase().includes('audio_') ||
        aRes.error.message.toLowerCase().includes('catatan') ||
        aRes.error.message.toLowerCase().includes('aktif'))
    ) {
      const fb = await supabase
        .from('aturan_pakai')
        .select('id, teks_id, teks_jv, teks_su, teks_mad, frekuensi, waktu_makan, created_at')
        .order('id');
      if (fb.error) throw fb.error;
      aturanRows = (fb.data as Array<Record<string, unknown>>) || [];
    } else {
      if (aRes.error) throw aRes.error;
      aturanRows = (aRes.data as Array<Record<string, unknown>>) || [];
    }

    if (fRes.error) throw fRes.error;

    return {
      faskes: (fRes.data as Faskes[]) || [],
      obat: obatRows.map(normalizeObatRow),
      aturan: aturanRows.map(normalizeAturanRow),
    };
  } catch (err) {
    return {
      faskes: [],
      obat: [],
      aturan: [],
      error: err instanceof Error ? err.message : 'Gagal membaca katalog dari Supabase.',
    };
  }
}

export function getNextObatId(obatList: Obat[]): string {
  let maxNum = 0;
  for (const item of obatList) {
    const match = /^(\d+)$/.exec(item.id.trim());
    if (match) maxNum = Math.max(maxNum, Number(match[1]));
  }
  return String(maxNum + 1).padStart(2, '0');
}

export function getNextAturanId(aturanList: AturanPakai[]): string {
  let maxNum = 0;
  for (const item of aturanList) {
    const match = /^A(\d+)$/i.exec(item.id.trim());
    if (match) maxNum = Math.max(maxNum, Number(match[1]));
  }
  return `A${maxNum + 1}`;
}

// ---------- Upload Audio MP3 (Manual File maupun Otomatis Base64) ----------
export type AudioSourceInput = Blob | string | null | undefined;

function sanitizeStorageId(id: string): string {
  return id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
}

function toMp3Blob(source: Blob | string): Blob {
  if (source instanceof Blob) {
    return new Blob([source], { type: 'audio/mpeg' });
  }
  const clean = source.includes(',') ? source.split(',')[1] : source;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'audio/mpeg' });
}

async function uploadAudioMp3(
  bahasa: BahasaKode,
  id: string,
  source: AudioSourceInput
): Promise<string | null> {
  if (!source) return null;
  const client = requireClient();
  const safeId = sanitizeStorageId(id);
  if (!safeId) throw new Error('Kode ID tidak valid untuk nama file MP3.');

  const filePath = `${bahasa}/${safeId}.mp3`;
  const blob = toMp3Blob(source);

  const { error } = await client.storage.from(AUDIO_BUCKET).upload(filePath, blob, {
    contentType: 'audio/mpeg',
    upsert: true,
    cacheControl: '3600',
  });

  if (error) {
    throw new Error(
      `Gagal mengunggah ${filePath}: ${error.message}. Pastikan bucket publik "audio" sudah dibuat lewat supabase/schema.sql.`
    );
  }

  const { data } = client.storage.from(AUDIO_BUCKET).getPublicUrl(filePath);
  return `${data.publicUrl}?v=${Date.now()}`;
}

// ---------- CRUD Obat ----------
export interface ObatWritePayload {
  id: string;
  nama: string;
  dosis: string;
  bentuk: string;
  aktif?: boolean;
  audio?: {
    id?: AudioSourceInput;
    jv?: AudioSourceInput;
    su?: AudioSourceInput;
    mad?: AudioSourceInput;
  };
  existingUrls?: {
    audio_id_url?: string | null;
    audio_jv_url?: string | null;
    audio_su_url?: string | null;
    audio_mad_url?: string | null;
  };
}

export async function upsertObat(payload: ObatWritePayload, isEdit: boolean): Promise<Obat> {
  const client = requireClient();
  const safeId = sanitizeStorageId(payload.id);
  if (!safeId) throw new Error('Kode obat hanya boleh berisi huruf, angka, atau tanda hubung.');

  const [idUrl, jvUrl, suUrl, madUrl] = await Promise.all([
    uploadAudioMp3('id', safeId, payload.audio?.id),
    uploadAudioMp3('jv', safeId, payload.audio?.jv),
    uploadAudioMp3('su', safeId, payload.audio?.su),
    uploadAudioMp3('mad', safeId, payload.audio?.mad),
  ]);

  const row = {
    id: safeId,
    nama: payload.nama.trim(),
    dosis: payload.dosis.trim(),
    bentuk: payload.bentuk.trim(),
    aktif: payload.aktif !== false,
    audio_id_url: idUrl ?? payload.existingUrls?.audio_id_url ?? null,
    audio_jv_url: jvUrl ?? payload.existingUrls?.audio_jv_url ?? null,
    audio_su_url: suUrl ?? payload.existingUrls?.audio_su_url ?? null,
    audio_mad_url: madUrl ?? payload.existingUrls?.audio_mad_url ?? null,
    updated_at: new Date().toISOString(),
  };

  const selectCols =
    'id, nama, dosis, bentuk, aktif, audio_id_url, audio_jv_url, audio_su_url, audio_mad_url, created_at';

  const query = isEdit
    ? client.from('obat').update(row).eq('id', safeId).select(selectCols).single()
    : client.from('obat').insert(row).select(selectCols).single();

  const { data, error } = await query;
  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan data obat ke Supabase.');
  }
  return normalizeObatRow(data as Record<string, unknown>);
}

export async function toggleObatAktif(id: string, aktif: boolean): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('obat')
    .update({ aktif, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message || 'Gagal memperbarui status obat.');
}

export async function deleteObat(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('obat').delete().eq('id', id);
  if (error) {
    if (error.message.toLowerCase().includes('foreign key')) {
      throw new Error(
        'Obat ini sudah dipakai pada etiket QR pasien. Gunakan tombol Nonaktifkan agar QR lama tetap valid.'
      );
    }
    throw new Error(error.message || 'Gagal menghapus obat.');
  }
}

// ---------- CRUD Aturan Pakai ----------
export interface AturanWritePayload {
  id: string;
  frekuensi: '1x1' | '2x1' | '3x1';
  waktu_makan: WaktuMakan;
  catatan: string;
  teks_id: string;
  teks_jv: string;
  teks_su: string;
  teks_mad: string;
  aktif?: boolean;
  audio?: {
    id?: AudioSourceInput;
    jv?: AudioSourceInput;
    su?: AudioSourceInput;
    mad?: AudioSourceInput;
  };
  existingUrls?: {
    audio_id_url?: string | null;
    audio_jv_url?: string | null;
    audio_su_url?: string | null;
    audio_mad_url?: string | null;
  };
}

export async function upsertAturanPakai(
  payload: AturanWritePayload,
  isEdit: boolean
): Promise<AturanPakai> {
  const client = requireClient();
  const safeId = sanitizeStorageId(payload.id);
  if (!safeId) throw new Error('Kode aturan pakai hanya boleh berisi huruf, angka, atau tanda hubung.');

  const [idUrl, jvUrl, suUrl, madUrl] = await Promise.all([
    uploadAudioMp3('id', safeId, payload.audio?.id),
    uploadAudioMp3('jv', safeId, payload.audio?.jv),
    uploadAudioMp3('su', safeId, payload.audio?.su),
    uploadAudioMp3('mad', safeId, payload.audio?.mad),
  ]);

  const row = {
    id: safeId,
    frekuensi: formatFrekuensi(payload.frekuensi),
    waktu_makan: payload.waktu_makan,
    catatan: payload.catatan.trim(),
    teks_id: payload.teks_id.trim(),
    teks_jv: payload.teks_jv.trim(),
    teks_su: payload.teks_su.trim(),
    teks_mad: payload.teks_mad.trim(),
    aktif: payload.aktif !== false,
    audio_id_url: idUrl ?? payload.existingUrls?.audio_id_url ?? null,
    audio_jv_url: jvUrl ?? payload.existingUrls?.audio_jv_url ?? null,
    audio_su_url: suUrl ?? payload.existingUrls?.audio_su_url ?? null,
    audio_mad_url: madUrl ?? payload.existingUrls?.audio_mad_url ?? null,
    updated_at: new Date().toISOString(),
  };

  const selectCols =
    'id, teks_id, teks_jv, teks_su, teks_mad, frekuensi, waktu_makan, catatan, aktif, audio_id_url, audio_jv_url, audio_su_url, audio_mad_url, created_at';

  const query = isEdit
    ? client.from('aturan_pakai').update(row).eq('id', safeId).select(selectCols).single()
    : client.from('aturan_pakai').insert(row).select(selectCols).single();

  const { data, error } = await query;
  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan aturan pakai ke Supabase.');
  }
  return normalizeAturanRow(data as Record<string, unknown>);
}

export async function toggleAturanAktif(id: string, aktif: boolean): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('aturan_pakai')
    .update({ aktif, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message || 'Gagal memperbarui status aturan pakai.');
}

export async function deleteAturanPakai(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('aturan_pakai').delete().eq('id', id);
  if (error) {
    if (error.message.toLowerCase().includes('foreign key')) {
      throw new Error(
        'Aturan pakai ini sudah dipakai pada etiket QR pasien. Gunakan tombol Nonaktifkan agar QR lama tetap valid.'
      );
    }
    throw new Error(error.message || 'Gagal menghapus aturan pakai.');
  }
}

// ---------- Operasi Tabel Etiket ----------
export async function fetchEtiketList(): Promise<Etiket[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('etiket')
    .select(ETIKET_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar etiket dari Supabase.');
  }
  return (data as Etiket[]) || [];
}

export async function createVerifiedEtiket(input: {
  faskes_id: string;
  obat_id: string;
  aturan_id: string;
  bahasa: BahasaKode;
  dibuat_oleh: string;
}): Promise<Etiket> {
  const client = requireClient();
  const token = generateRandomToken();
  const nowIso = new Date().toISOString();

  const { data, error } = await client
    .from('etiket')
    .insert({
      token,
      faskes_id: input.faskes_id,
      obat_id: input.obat_id,
      aturan_id: input.aturan_id,
      bahasa: input.bahasa,
      verified_by_pharmacist: true,
      verified_at: nowIso,
      dibuat_oleh: input.dibuat_oleh,
      aktif: true,
    })
    .select(ETIKET_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan etiket terverifikasi ke Supabase.');
  }
  return data as Etiket;
}

export async function updateEtiketAktif(
  token: string,
  aktif: boolean,
  userId: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('etiket')
    .update({ aktif })
    .eq('token', token)
    .eq('dibuat_oleh', userId);

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui status etiket.');
  }
}

export async function fetchEtiketByToken(token: string): Promise<EtiketDetail | null> {
  const cleanToken = token.trim();
  if (!cleanToken || !supabase) return null;

  const [master, etiketRes] = await Promise.all([
    fetchMasterData(true),
    supabase
      .from('etiket')
      .select(ETIKET_COLUMNS)
      .eq('token', cleanToken)
      .eq('aktif', true)
      .eq('verified_by_pharmacist', true)
      .maybeSingle(),
  ]);

  if (etiketRes.error || !etiketRes.data) return null;
  const item = etiketRes.data as Etiket;
  return {
    ...item,
    obat: master.obat.find((o) => o.id === item.obat_id),
    aturan: master.aturan.find((a) => a.id === item.aturan_id),
    faskes: master.faskes.find((f) => f.id === item.faskes_id),
  };
}
