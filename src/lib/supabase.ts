import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import {
  formatFrekuensi,
  type AturanPakai,
  type BahasaKode,
  type Etiket,
  type EtiketDetail,
  type Faskes,
  type NotifikasiItem,
  type NotifikasiKategori,
  type Obat,
  type PharmacistProfile,
  type WaktuMakan,
} from '../types';

const AUDIO_BUCKET = 'audio';
const ETIKET_BASE_COLUMNS =
  'token, faskes_id, obat_id, aturan_id, bahasa, verified_by_pharmacist, verified_at, dibuat_oleh, aktif, created_at';
const ETIKET_COLUMNS = `${ETIKET_BASE_COLUMNS}, pasien_id, nama_panggilan_publik`;
const ETIKET_PUBLIC_COLUMNS =
  'token, faskes_id, obat_id, aturan_id, bahasa, verified_by_pharmacist, verified_at, aktif, created_at, nama_panggilan_publik';
const ETIKET_PUBLIC_BASE_COLUMNS =
  'token, faskes_id, obat_id, aturan_id, bahasa, verified_by_pharmacist, verified_at, aktif, created_at';

const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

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
    throw new Error('Koneksi layanan belum siap. Periksa konfigurasi aplikasi Anda.');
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
    return 'Login Google belum diaktifkan pada proyek autentikasi Anda.';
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
  if (lower.includes('password should be at least')) {
    return 'Kata sandi baru minimal 6 karakter.';
  }
  return rawMessage;
}

export async function signInPharmacist(email: string, password: string): Promise<Session> {
  const client = requireClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    throw new Error(formatAuthError(error?.message || 'Email atau kata sandi tidak sesuai.'));
  }
  return data.session;
}

export async function signUpPharmacist(
  email: string,
  password: string,
  namaApoteker: string,
  namaInstansi: string,
  nomorSipa: string,
  teleponInstansi: string,
  alamatInstansi: string
): Promise<{ session: Session | null; needsEmailConfirmation: boolean }> {
  const client = requireClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        nama_apoteker: namaApoteker.trim(),
        nama_instansi: namaInstansi.trim(),
        nomor_sipa: nomorSipa.trim(),
        telepon_instansi: teleponInstansi.trim(),
        alamat_instansi: alamatInstansi.trim(),
      },
    },
  });
  if (error) {
    throw new Error(formatAuthError(error.message || 'Gagal mendaftarkan akun baru.'));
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
    throw new Error(formatAuthError(error.message || 'Gagal membuka login Google.'));
  }
}

export async function signOutPharmacist(scope: 'local' | 'global' = 'local'): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut({ scope });
}

export async function updateAccountPassword(newPassword: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) {
    throw new Error(formatAuthError(error.message || 'Gagal memperbarui kata sandi.'));
  }
}

export async function fetchPharmacistProfile(userId: string): Promise<PharmacistProfile | null> {
  if (!supabase) return null;

  const fullRes = await supabase
    .from('profiles')
    .select(
      'id, nama_apoteker, nama_instansi, alamat_instansi, telepon_instansi, nomor_sipa, email, peran, created_at'
    )
    .eq('id', userId)
    .maybeSingle();

  if (!fullRes.error && fullRes.data) {
    return fullRes.data as PharmacistProfile;
  }

  const basicRes = await supabase
    .from('profiles')
    .select('id, nama_apoteker, email, peran, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (basicRes.error || !basicRes.data) return null;
  return basicRes.data as PharmacistProfile;
}

export interface ProfileUpdatePayload {
  id: string;
  email: string;
  nama_apoteker: string;
  nama_instansi: string;
  alamat_instansi?: string;
  telepon_instansi?: string;
  nomor_sipa?: string;
}

export async function updatePharmacistProfile(
  payload: ProfileUpdatePayload
): Promise<PharmacistProfile> {
  const client = requireClient();

  const metaUpdate = {
    nama_apoteker: payload.nama_apoteker.trim(),
    nama_instansi: payload.nama_instansi.trim(),
    alamat_instansi: String(payload.alamat_instansi ?? '').trim(),
    telepon_instansi: String(payload.telepon_instansi ?? '').trim(),
    nomor_sipa: String(payload.nomor_sipa ?? '').trim(),
  };

  await client.auth.updateUser({ data: metaUpdate }).catch(() => undefined);

  const row = {
    id: payload.id,
    email: payload.email,
    ...metaUpdate,
    updated_at: new Date().toISOString(),
  };

  const fullRes = await client
    .from('profiles')
    .upsert(row, { onConflict: 'id' })
    .select(
      'id, nama_apoteker, nama_instansi, alamat_instansi, telepon_instansi, nomor_sipa, email, peran, created_at'
    )
    .single();

  if (!fullRes.error && fullRes.data) {
    return fullRes.data as PharmacistProfile;
  }

  const basicRes = await client
    .from('profiles')
    .upsert(
      {
        id: payload.id,
        email: payload.email,
        nama_apoteker: metaUpdate.nama_apoteker,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('id, nama_apoteker, email, peran, created_at')
    .single();

  if (basicRes.error || !basicRes.data) {
    throw new Error(basicRes.error?.message || 'Gagal menyimpan perubahan profil.');
  }

  return {
    ...(basicRes.data as PharmacistProfile),
    nama_instansi: metaUpdate.nama_instansi,
    alamat_instansi: metaUpdate.alamat_instansi,
    telepon_instansi: metaUpdate.telepon_instansi,
    nomor_sipa: metaUpdate.nomor_sipa,
  };
}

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
      error: 'Koneksi layanan belum dikonfigurasi.',
    };
  }

  try {
    const fResPromise = supabase
      .from('faskes')
      .select('id, nama, kode_faskes, created_at')
      .order('id');

    let oQuery = supabase
      .from('obat')
      .select('id, nama, dosis, bentuk, aktif, created_at')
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

    if (oRes.error) throw oRes.error;
    const obatRows = (oRes.data as Array<Record<string, unknown>>) || [];

    let aturanRows: Array<Record<string, unknown>> = [];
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
      error: err instanceof Error ? err.message : 'Gagal membaca data katalog.',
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
    throw new Error(`Gagal mengunggah audio ${filePath}: ${error.message}`);
  }

  const { data } = client.storage.from(AUDIO_BUCKET).getPublicUrl(filePath);
  return `${data.publicUrl}?v=${Date.now()}`;
}

export interface ObatWritePayload {
  id: string;
  nama: string;
  dosis: string;
  bentuk: string;
  aktif?: boolean;
}

export async function upsertObat(payload: ObatWritePayload, isEdit: boolean): Promise<Obat> {
  const client = requireClient();
  const safeId = sanitizeStorageId(payload.id);
  if (!safeId) throw new Error('Kode obat hanya boleh berisi huruf, angka, atau tanda hubung.');

  const row = {
    id: safeId,
    nama: payload.nama.trim(),
    dosis: payload.dosis.trim(),
    bentuk: payload.bentuk.trim(),
    aktif: payload.aktif !== false,
    updated_at: new Date().toISOString(),
  };

  const selectCols = 'id, nama, dosis, bentuk, aktif, created_at';
  const query = isEdit
    ? client.from('obat').update(row).eq('id', safeId).select(selectCols).single()
    : client.from('obat').insert(row).select(selectCols).single();

  const { data, error } = await query;
  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan data obat.');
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

  const runWrite = (freqValue: string | number) => {
    const nextRow = { ...row, frekuensi: freqValue };
    return isEdit
      ? client.from('aturan_pakai').update(nextRow).eq('id', safeId).select(selectCols).single()
      : client.from('aturan_pakai').insert(nextRow).select(selectCols).single();
  };

  let { data, error } = await runWrite(row.frekuensi);

  if (error && error.message.toLowerCase().includes('invalid input syntax for type integer')) {
    const numericMatch = /^(\d+)/.exec(String(row.frekuensi));
    const numericFreq = numericMatch ? Number(numericMatch[1]) : 1;
    const retry = await runWrite(numericFreq);
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(error?.message || 'Gagal menyimpan aturan pakai.');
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

export async function fetchNotifikasi(userId: string): Promise<NotifikasiItem[]> {
  if (!supabase || !userId) return [];
  const { data, error } = await supabase
    .from('notifikasi')
    .select('id, user_id, judul, pesan, kategori, dibaca, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(40);

  if (error || !data) return [];
  return data as NotifikasiItem[];
}

export async function createNotifikasi(input: {
  user_id: string;
  judul: string;
  pesan: string;
  kategori: NotifikasiKategori;
}): Promise<NotifikasiItem | null> {
  if (!supabase || !input.user_id) return null;
  const { data, error } = await supabase
    .from('notifikasi')
    .insert({
      user_id: input.user_id,
      judul: input.judul.trim(),
      pesan: input.pesan.trim(),
      kategori: input.kategori,
      dibaca: false,
    })
    .select('id, user_id, judul, pesan, kategori, dibaca, created_at')
    .single();

  if (error || !data) return null;
  return data as NotifikasiItem;
}

export async function markNotifikasiRead(id: string, userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('notifikasi').update({ dibaca: true }).eq('id', id).eq('user_id', userId);
}

export async function markAllNotifikasiRead(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('notifikasi').update({ dibaca: true }).eq('user_id', userId).eq('dibaca', false);
}

export async function clearAllNotifikasi(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('notifikasi').delete().eq('user_id', userId);
}

const LS_KEY_ETIKET_LINKS = 'suaraetiket_etiket_patient_links';

function readLocalEtiketLinks(): Record<
  string,
  { pasien_id?: string | null; nama_panggilan_publik?: string | null }
> {
  try {
    const raw = localStorage.getItem(LS_KEY_ETIKET_LINKS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalEtiketLink(
  token: string,
  pasienId?: string | null,
  namaPanggilanPublik?: string | null
): void {
  if (!token || (!pasienId && !namaPanggilanPublik)) return;
  try {
    const current = readLocalEtiketLinks();
    current[token] = {
      pasien_id: pasienId || null,
      nama_panggilan_publik: namaPanggilanPublik?.trim() || null,
    };
    localStorage.setItem(LS_KEY_ETIKET_LINKS, JSON.stringify(current));
  } catch {
  }
}

function mergeLocalEtiketLinks(items: Etiket[]): Etiket[] {
  const links = readLocalEtiketLinks();
  return items.map((item) => {
    const extra = links[item.token];
    if (!extra) return item;
    return {
      ...item,
      pasien_id: item.pasien_id ?? extra.pasien_id ?? null,
      nama_panggilan_publik: item.nama_panggilan_publik ?? extra.nama_panggilan_publik ?? null,
    };
  });
}

function isMissingEtiketColumnError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('pasien_id') ||
    lower.includes('nama_panggilan_publik') ||
    lower.includes('column')
  );
}

export async function fetchEtiketList(): Promise<Etiket[]> {
  const client = requireClient();
  const res = await client
    .from('etiket')
    .select(ETIKET_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(200);

  if (!res.error) {
    return mergeLocalEtiketLinks((res.data as Etiket[]) || []);
  }

  if (isMissingEtiketColumnError(res.error.message)) {
    const baseRes = await client
      .from('etiket')
      .select(ETIKET_BASE_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(200);
    if (baseRes.error) {
      throw new Error(baseRes.error.message || 'Gagal memuat daftar etiket.');
    }
    return mergeLocalEtiketLinks((baseRes.data as Etiket[]) || []);
  }

  throw new Error(res.error.message || 'Gagal memuat daftar etiket.');
}

export async function createVerifiedEtiket(input: {
  faskes_id: string;
  obat_id: string;
  aturan_id: string;
  bahasa: BahasaKode;
  dibuat_oleh: string;
  pasien_id?: string | null;
  nama_panggilan_publik?: string | null;
}): Promise<Etiket> {
  const client = requireClient();
  const token = generateRandomToken();
  const nowIso = new Date().toISOString();
  const cleanNickname = input.nama_panggilan_publik?.trim().slice(0, 40) || null;
  const cleanPasienId = input.pasien_id?.trim() || null;

  const basePayload = {
    token,
    faskes_id: input.faskes_id,
    obat_id: input.obat_id,
    aturan_id: input.aturan_id,
    bahasa: input.bahasa,
    verified_by_pharmacist: true,
    verified_at: nowIso,
    dibuat_oleh: input.dibuat_oleh,
    aktif: true,
  };

  const res = await client
    .from('etiket')
    .insert({
      ...basePayload,
      pasien_id: cleanPasienId,
      nama_panggilan_publik: cleanNickname,
    })
    .select(ETIKET_COLUMNS)
    .single();

  let rawSaved: Etiket | null = res.error ? null : (res.data as Etiket);

  if (
    res.error &&
    (isMissingEtiketColumnError(res.error.message) ||
      res.error.message.toLowerCase().includes('foreign key'))
  ) {
    const baseRes = await client
      .from('etiket')
      .insert(basePayload)
      .select(ETIKET_BASE_COLUMNS)
      .single();
    if (baseRes.error || !baseRes.data) {
      throw new Error(baseRes.error?.message || 'Gagal menyimpan etiket terverifikasi.');
    }
    rawSaved = baseRes.data as Etiket;
  } else if (res.error) {
    throw new Error(res.error.message || 'Gagal menyimpan etiket terverifikasi.');
  }

  if (!rawSaved) {
    throw new Error('Gagal menyimpan etiket terverifikasi.');
  }

  saveLocalEtiketLink(token, cleanPasienId, cleanNickname);

  return {
    ...rawSaved,
    pasien_id: rawSaved.pasien_id ?? cleanPasienId,
    nama_panggilan_publik: rawSaved.nama_panggilan_publik ?? cleanNickname,
  };
}

export async function updateEtiketAktif(
  token: string,
  aktif: boolean,
  _userId: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('etiket').update({ aktif }).eq('token', token);

  if (error) {
    throw new Error(error.message || 'Gagal memperbarui status etiket.');
  }
}

export async function fetchEtiketByToken(token: string): Promise<EtiketDetail | null> {
  const cleanToken = token.trim();
  if (!cleanToken || !supabase) return null;

  const queryEtiket = async () => {
    const res = await supabase
      .from('etiket')
      .select(ETIKET_PUBLIC_COLUMNS)
      .eq('token', cleanToken)
      .eq('aktif', true)
      .eq('verified_by_pharmacist', true)
      .maybeSingle();

    if (res.error && isMissingEtiketColumnError(res.error.message)) {
      return supabase
        .from('etiket')
        .select(ETIKET_PUBLIC_BASE_COLUMNS)
        .eq('token', cleanToken)
        .eq('aktif', true)
        .eq('verified_by_pharmacist', true)
        .maybeSingle();
    }
    return res;
  };

  const [master, etiketRes] = await Promise.all([fetchMasterData(true), queryEtiket()]);

  if (etiketRes.error || !etiketRes.data) return null;
  const item = etiketRes.data as unknown as Etiket;
  const localExtra = readLocalEtiketLinks()[item.token];
  return {
    ...item,
    nama_panggilan_publik:
      item.nama_panggilan_publik ?? localExtra?.nama_panggilan_publik ?? null,
    obat: master.obat.find((o) => o.id === item.obat_id),
    aturan: master.aturan.find((a) => a.id === item.aturan_id),
    faskes: master.faskes.find((f) => f.id === item.faskes_id),
  };
}
