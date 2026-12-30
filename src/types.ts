export type BahasaKode = 'id' | 'jv' | 'su' | 'mad';

export type WaktuMakan = 'sebelum' | 'sesudah' | 'saat';

export type NotifikasiKategori = 'obat' | 'aturan' | 'etiket' | 'profil' | 'pengaturan' | 'sistem';

export interface PharmacistProfile {
  id: string;
  nama_apoteker: string;
  nama_instansi?: string;
  alamat_instansi?: string;
  telepon_instansi?: string;
  nomor_sipa?: string;
  email: string;
  peran: 'apoteker' | 'admin';
  created_at?: string;
}

export interface NotifikasiItem {
  id: string;
  user_id: string;
  judul: string;
  pesan: string;
  kategori: NotifikasiKategori;
  dibaca: boolean;
  created_at: string;
}

export interface AppSettings {
  defaultBahasa: BahasaKode;
  textSize: 'normal' | 'large';
  toastsEnabled: boolean;
  showTicketCodeOnSticker: boolean;
}

export interface Faskes {
  id: string;
  nama: string;
  kode_faskes: string;
  created_at?: string;
}

export interface Obat {
  id: string;
  nama: string;
  dosis: string;
  bentuk: string;
  aktif: boolean;
  created_at?: string;
}

export interface AturanPakai {
  id: string;
  teks_id: string;
  teks_jv: string;
  teks_su: string;
  teks_mad: string;
  frekuensi: string;
  waktu_makan: WaktuMakan;
  catatan?: string;
  aktif?: boolean;
  audio_id_url?: string | null;
  audio_jv_url?: string | null;
  audio_su_url?: string | null;
  audio_mad_url?: string | null;
  created_at?: string;
}

export type JenisKelamin = 'L' | 'P' | '';

export interface Pasien {
  id: string;
  instansi_key: string;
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
  created_at: string;
  updated_at: string;
}

export interface Etiket {
  token: string;
  faskes_id: string;
  obat_id: string;
  aturan_id: string;
  bahasa: BahasaKode;
  verified_by_pharmacist: boolean;
  verified_at: string;
  dibuat_oleh: string;
  aktif: boolean;
  created_at: string;
  pasien_id?: string | null;
  nama_panggilan_publik?: string | null;
}

export interface EtiketDetail extends Etiket {
  obat?: Obat;
  aturan?: AturanPakai;
  faskes?: Faskes;
}

export function normalizeInstansiKey(namaInstansi: string | null | undefined): string {
  return String(namaInstansi ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function formatUsia(tanggalLahir: string | null | undefined): string {
  const raw = String(tanggalLahir ?? '').trim();
  if (!raw) return '—';
  const dob = new Date(raw);
  if (Number.isNaN(dob.getTime())) return '—';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  if (age < 0 || age > 130) return '—';
  return `${age} th`;
}

export function formatJenisKelamin(jk: JenisKelamin | string | null | undefined): string {
  if (jk === 'L') return 'Laki-laki';
  if (jk === 'P') return 'Perempuan';
  return '—';
}

export function maskNik(nik: string | null | undefined): string {
  const clean = String(nik ?? '').replace(/\D/g, '');
  if (clean.length !== 16) return clean || '—';
  return `${clean.slice(0, 4)}••••••${clean.slice(12)}`;
}

export const BAHASA_AKTIF: ReadonlyArray<{
  kode: BahasaKode;
  label: string;
  ringkas: string;
}> = [
  { kode: 'id', label: 'Bahasa Indonesia', ringkas: 'Indonesia (id)' },
  { kode: 'jv', label: 'Bahasa Jawa', ringkas: 'Jawa (jv)' },
  { kode: 'su', label: 'Bahasa Sunda', ringkas: 'Sunda (su)' },
  { kode: 'mad', label: 'Bahasa Madura', ringkas: 'Madura (mad)' },
];

export const BAHASA_LABEL: Record<BahasaKode, string> = {
  id: 'Bahasa Indonesia',
  jv: 'Bahasa Jawa',
  su: 'Bahasa Sunda',
  mad: 'Bahasa Madura',
};

export function isBahasaKode(value: string | null | undefined): value is BahasaKode {
  return value === 'id' || value === 'jv' || value === 'su' || value === 'mad';
}

export function getAturanText(aturan: AturanPakai, bahasa: BahasaKode): string {
  const raw =
    bahasa === 'id'
      ? aturan.teks_id
      : bahasa === 'jv'
        ? aturan.teks_jv
        : bahasa === 'su'
          ? aturan.teks_su
          : aturan.teks_mad;
  return String(raw ?? aturan.teks_id ?? '');
}

export function isSafeAudioUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/audio/')) return true;
  if (trimmed.startsWith('data:audio/mpeg;base64,')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getAudioPath(bahasa: BahasaKode, id: string): string {
  return `/audio/${bahasa}/${id}.mp3`;
}

export function getItemAudioUrl(
  item: Pick<AturanPakai, 'id' | 'audio_id_url' | 'audio_jv_url' | 'audio_su_url' | 'audio_mad_url'>,
  bahasa: BahasaKode
): string {
  const uploadedUrl =
    bahasa === 'id'
      ? item.audio_id_url
      : bahasa === 'jv'
        ? item.audio_jv_url
        : bahasa === 'su'
          ? item.audio_su_url
          : item.audio_mad_url;
  if (isSafeAudioUrl(uploadedUrl)) return uploadedUrl.trim();
  return getAudioPath(bahasa, item.id);
}

export function hasUploadedAudio(
  item: Pick<AturanPakai, 'audio_id_url' | 'audio_jv_url' | 'audio_su_url' | 'audio_mad_url'>
): boolean {
  return Boolean(
    isSafeAudioUrl(item.audio_id_url) ||
      isSafeAudioUrl(item.audio_jv_url) ||
      isSafeAudioUrl(item.audio_su_url) ||
      isSafeAudioUrl(item.audio_mad_url)
  );
}

export function formatFrekuensi(frekuensi: string | number | null | undefined): string {
  const text = String(frekuensi ?? '').trim();
  if (!text) return '1x1';
  return /^\d+$/.test(text) ? `${text}x1` : text;
}

export function buildStandardDosageText(
  frekuensi: '1x1' | '2x1' | '3x1',
  waktuMakan: WaktuMakan,
  catatan?: string
): string {
  const freqPhrase =
    frekuensi === '3x1'
      ? 'Diminum 3 kali sehari 1 dosis (pagi, siang, malam)'
      : frekuensi === '2x1'
        ? 'Diminum 2 kali sehari 1 dosis (pagi dan malam)'
        : 'Diminum 1 kali sehari 1 dosis (pada malam hari)';

  const mealPhrase =
    waktuMakan === 'sebelum'
      ? 'sebelum makan.'
      : waktuMakan === 'saat'
        ? 'saat makan.'
        : 'sesudah makan.';

  const cleanNote = String(catatan ?? '').trim();
  if (!cleanNote) return `${freqPhrase} ${mealPhrase}`;
  const formattedNote = /[.!?]$/.test(cleanNote) ? cleanNote : `${cleanNote}.`;
  return `${freqPhrase} ${mealPhrase} ${formattedNote}`;
}

export function parseWaktuList(aturan: AturanPakai): Array<'pagi' | 'siang' | 'malam'> {
  const teks = String(aturan.teks_id ?? '');
  const freq = String(aturan.frekuensi ?? '').trim();
  const combined = `${teks} ${freq}`.toLowerCase();
  const out: Array<'pagi' | 'siang' | 'malam'> = [];
  if (combined.includes('pagi')) out.push('pagi');
  if (combined.includes('siang')) out.push('siang');
  if (combined.includes('malam')) out.push('malam');
  if (out.length === 0) {
    if (freq.startsWith('3')) return ['pagi', 'siang', 'malam'];
    if (freq.startsWith('2')) return ['pagi', 'malam'];
    return ['malam'];
  }
  return out;
}

export type LaporanStatus = 'baru' | 'dalam_penanganan' | 'selesai';

export interface LaporanUser {
  id: string;
  nama_pengirim: string;
  nama_instansi: string;
  kontak: string;
  topik: string;
  pesan: string;
  status: LaporanStatus;
  created_at: string;
  catatan_admin?: string;
}

export type MaintenanceStatus = 'belum_dilakukan' | 'sedang_diproses' | 'selesai';

export interface MaintenanceItem {
  id: string;
  laporan_id?: string | null;
  laporan_pengirim?: string;
  judul: string;
  deskripsi: string;
  status: MaintenanceStatus;
  solusi?: string;
  created_at: string;
  updated_at: string;
}
