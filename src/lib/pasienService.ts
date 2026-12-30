import { supabase } from './supabase';
import { normalizeInstansiKey, type JenisKelamin, type Pasien } from '../types';

const LS_KEY_PASIEN = 'suaraetiket_pasien_list';
const PASIEN_COLUMNS =
  'id, instansi_key, nama_instansi, nama_lengkap, nama_panggilan, nik, no_rm, tanggal_lahir, jenis_kelamin, telepon, alamat, riwayat_alergi, catatan_medis, dibuat_oleh, created_at, updated_at';

export interface PasienWritePayload {
  id?: string;
  nama_instansi: string;
  nama_lengkap: string;
  nama_panggilan: string;
  nik: string;
  no_rm: string;
  tanggal_lahir: string;
  jenis_kelamin: JenisKelamin;
  telepon: string;
  alamat: string;
  riwayat_alergi: string;
  catatan_medis: string;
  dibuat_oleh: string;
}

function generateLocalUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizePasienRow(row: Record<string, unknown>): Pasien {
  const jk = String(row.jenis_kelamin ?? '').trim().toUpperCase();
  const jenisKelamin: JenisKelamin = jk === 'L' || jk === 'P' ? jk : '';
  const namaInstansi = String(row.nama_instansi ?? '').trim();
  return {
    id: String(row.id ?? ''),
    instansi_key: normalizeInstansiKey(String(row.instansi_key ?? namaInstansi)),
    nama_instansi: namaInstansi,
    nama_lengkap: String(row.nama_lengkap ?? '').trim(),
    nama_panggilan: String(row.nama_panggilan ?? '').trim(),
    nik: String(row.nik ?? '').replace(/\D/g, ''),
    no_rm: String(row.no_rm ?? '').trim(),
    tanggal_lahir: row.tanggal_lahir ? String(row.tanggal_lahir).slice(0, 10) : '',
    jenis_kelamin: jenisKelamin,
    telepon: String(row.telepon ?? '').trim(),
    alamat: String(row.alamat ?? '').trim(),
    riwayat_alergi: String(row.riwayat_alergi ?? '').trim(),
    catatan_medis: String(row.catatan_medis ?? '').trim(),
    dibuat_oleh: String(row.dibuat_oleh ?? ''),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

function readAllStoredPasien(): Pasien[] {
  try {
    const raw = localStorage.getItem(LS_KEY_PASIEN);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((r) => normalizePasienRow(r)) : [];
  } catch {
    return [];
  }
}

function writeAllStoredPasien(list: Pasien[]): void {
  try {
    localStorage.setItem(LS_KEY_PASIEN, JSON.stringify(list));
  } catch {
  }
}

function saveScopedLocalPasien(instansiKey: string, nextList: Pasien[]): void {
  const others = readAllStoredPasien().filter((p) => p.instansi_key !== instansiKey);
  writeAllStoredPasien([...nextList, ...others]);
}

function isMissingTableOrSchemaError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('relation') ||
    lower.includes('does not exist') ||
    lower.includes('schema cache') ||
    lower.includes('could not find the table') ||
    lower.includes('column')
  );
}

export function validatePasienPayload(payload: PasienWritePayload): string | null {
  if (!normalizeInstansiKey(payload.nama_instansi)) {
    return 'Nama apotek/instansi belum lengkap pada profil Anda.';
  }
  if (payload.nama_lengkap.trim().length < 2) {
    return 'Nama lengkap pasien wajib diisi (minimal 2 karakter).';
  }
  const cleanNik = payload.nik.replace(/\D/g, '');
  if (cleanNik.length !== 16) {
    return 'NIK wajib terdiri dari tepat 16 digit angka.';
  }
  if (payload.no_rm.trim().length < 2) {
    return 'Nomor rekam medis (No. RM) wajib diisi.';
  }
  if (payload.tanggal_lahir.trim()) {
    const dt = new Date(payload.tanggal_lahir);
    if (Number.isNaN(dt.getTime()) || dt > new Date()) {
      return 'Tanggal lahir tidak valid atau melewati hari ini.';
    }
  }
  if (payload.nama_panggilan.trim().length > 40) {
    return 'Nama panggilan maksimal 40 karakter.';
  }
  return null;
}

export async function fetchPasienList(
  namaInstansi: string
): Promise<{ items: Pasien[]; source: 'supabase' | 'local'; error?: string }> {
  const instansiKey = normalizeInstansiKey(namaInstansi);
  if (!instansiKey) {
    return { items: [], source: 'local' };
  }

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('pasien')
        .select(PASIEN_COLUMNS)
        .eq('instansi_key', instansiKey)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const normalized = data.map((row) => normalizePasienRow(row as Record<string, unknown>));
        saveScopedLocalPasien(instansiKey, normalized);
        return { items: normalized, source: 'supabase' };
      }

      if (error && !isMissingTableOrSchemaError(error.message)) {
        const localFallback = readAllStoredPasien().filter((p) => p.instansi_key === instansiKey);
        return { items: localFallback, source: 'local', error: error.message };
      }
    } catch {
    }
  }

  const localItems = readAllStoredPasien()
    .filter((p) => p.instansi_key === instansiKey)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { items: localItems, source: 'local' };
}

export async function upsertPasien(
  payload: PasienWritePayload
): Promise<{ item: Pasien; source: 'supabase' | 'local' }> {
  const validationErr = validatePasienPayload(payload);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const instansiKey = normalizeInstansiKey(payload.nama_instansi);
  const cleanNik = payload.nik.replace(/\D/g, '');
  const cleanNoRm = payload.no_rm.trim();
  const now = new Date().toISOString();
  const isEdit = Boolean(payload.id);

  const currentLocal = readAllStoredPasien().filter((p) => p.instansi_key === instansiKey);
  const dupLocal = currentLocal.find(
    (p) => p.no_rm.toLowerCase() === cleanNoRm.toLowerCase() && p.id !== payload.id
  );
  if (dupLocal) {
    throw new Error(
      `Nomor RM "${cleanNoRm}" sudah dipakai oleh pasien ${dupLocal.nama_lengkap} di apotek ini.`
    );
  }

  const record: Pasien = {
    id: payload.id || generateLocalUuid(),
    instansi_key: instansiKey,
    nama_instansi: payload.nama_instansi.trim(),
    nama_lengkap: payload.nama_lengkap.trim(),
    nama_panggilan: payload.nama_panggilan.trim(),
    nik: cleanNik,
    no_rm: cleanNoRm,
    tanggal_lahir: payload.tanggal_lahir.trim(),
    jenis_kelamin: payload.jenis_kelamin,
    telepon: payload.telepon.trim(),
    alamat: payload.alamat.trim(),
    riwayat_alergi: payload.riwayat_alergi.trim(),
    catatan_medis: payload.catatan_medis.trim(),
    dibuat_oleh: payload.dibuat_oleh,
    created_at: now,
    updated_at: now,
  };

  let savedToSupabase = false;
  let finalItem = record;

  if (supabase) {
    const dbRow = {
      ...(isEdit ? {} : { id: record.id }),
      instansi_key: record.instansi_key,
      nama_instansi: record.nama_instansi,
      nama_lengkap: record.nama_lengkap,
      nama_panggilan: record.nama_panggilan,
      nik: record.nik,
      no_rm: record.no_rm,
      tanggal_lahir: record.tanggal_lahir || null,
      jenis_kelamin: record.jenis_kelamin,
      telepon: record.telepon,
      alamat: record.alamat,
      riwayat_alergi: record.riwayat_alergi,
      catatan_medis: record.catatan_medis,
      ...(isEdit ? {} : { dibuat_oleh: record.dibuat_oleh }),
      updated_at: now,
    };

    try {
      const query = isEdit
        ? supabase
            .from('pasien')
            .update(dbRow)
            .eq('id', record.id)
            .eq('instansi_key', instansiKey)
            .select(PASIEN_COLUMNS)
            .single()
        : supabase.from('pasien').insert(dbRow).select(PASIEN_COLUMNS).single();

      const { data, error } = await query;
      if (!error && data) {
        savedToSupabase = true;
        finalItem = normalizePasienRow(data as Record<string, unknown>);
      } else if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('duplicate') || lower.includes('unique')) {
          throw new Error(`Nomor RM "${cleanNoRm}" sudah terdaftar di apotek Anda.`);
        }
        if (!isMissingTableOrSchemaError(error.message)) {
          throw new Error(error.message || 'Gagal menyimpan data pasien.');
        }
      }
    } catch (err) {
      if (err instanceof Error && !isMissingTableOrSchemaError(err.message)) {
        throw err;
      }
    }
  }

  const nextLocal = isEdit
    ? currentLocal.map((p) => (p.id === finalItem.id ? { ...p, ...finalItem, created_at: p.created_at } : p))
    : [finalItem, ...currentLocal.filter((p) => p.id !== finalItem.id)];
  saveScopedLocalPasien(instansiKey, nextLocal);

  return { item: finalItem, source: savedToSupabase ? 'supabase' : 'local' };
}

export async function deletePasien(
  id: string,
  namaInstansi: string
): Promise<void> {
  const instansiKey = normalizeInstansiKey(namaInstansi);
  if (supabase && instansiKey) {
    try {
      const { error } = await supabase
        .from('pasien')
        .delete()
        .eq('id', id)
        .eq('instansi_key', instansiKey);
      if (error && !isMissingTableOrSchemaError(error.message)) {
        throw new Error(error.message || 'Gagal menghapus data pasien.');
      }
    } catch (err) {
      if (err instanceof Error && !isMissingTableOrSchemaError(err.message)) {
        throw err;
      }
    }
  }

  const remaining = readAllStoredPasien().filter(
    (p) => !(p.id === id && p.instansi_key === instansiKey)
  );
  writeAllStoredPasien(remaining);
}
