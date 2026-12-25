import { supabase } from './supabase';
import type { LaporanStatus, LaporanUser, MaintenanceItem, MaintenanceStatus } from '../types';

const LS_KEY_LAPORAN = 'suaraetiket_laporan_list';
const LS_KEY_MAINTENANCE = 'suaraetiket_maintenance_list';

const SEED_LAPORAN: LaporanUser[] = [
  {
    id: 'LAP-101',
    nama_pengirim: 'Nadiya Putri Intan Nur Rahmadhani',
    nama_instansi: 'Apotek K-24',
    kontak: 'nadiyarahmadhani481@gmail.com',
    topik: 'Saran bahasa daerah',
    pesan: 'Mungkin bisa ditambahkan opsi suara aturan pakai dalam bahasa Minang untuk menjangkau pasien lansia di wilayah Sumatera Barat.',
    status: 'dalam_penanganan',
    created_at: new Date(Date.now() - 3600 * 1000 * 4).toISOString(),
    catatan_admin: 'Masuk dalam jadwal maintenance sprint berikutnya.',
  },
  {
    id: 'LAP-102',
    nama_pengirim: 'Apt. Rizki Pratama, S.Farm',
    nama_instansi: 'Puskesmas Kebon Jeruk',
    kontak: '081298765432',
    topik: 'Kendala audio atau cetak QR',
    pesan: 'Tampilan stiker thermal 50x30 mm sedikit terpotong margin kanan pada beberapa tipe printer Bluetooth mobile.',
    status: 'baru',
    created_at: new Date(Date.now() - 3600 * 1000 * 1).toISOString(),
  },
];

const SEED_MAINTENANCE: MaintenanceItem[] = [
  {
    id: 'MNT-201',
    laporan_id: 'LAP-101',
    laporan_pengirim: 'Nadiya Putri Intan Nur Rahmadhani (Apotek K-24)',
    judul: 'Penambahan Terjemahan & Audio Bahasa Minang',
    deskripsi: 'Menyiapkan basis data frasa aturan pakai untuk dialek Minang serta integrasi pemutaran suara instruksi obat bagi pasien.',
    status: 'sedang_diproses',
    solusi: 'Sedang dalam peninjauan naskah farmasi dan penyelarasan klip suara.',
    created_at: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
    updated_at: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
  },
  {
    id: 'MNT-200',
    laporan_id: null,
    judul: 'Pemindai Kamera QR & Dukungan Unggah Berkas Gambar',
    deskripsi: 'Menyediakan pemindai kamera interaktif untuk HP dan opsi unggah foto/screenshot QR untuk pengguna laptop atau PC.',
    status: 'selesai',
    solusi: 'Modul pemindai kamera live dan tombol unggah berkas QR berhasil diintegrasikan dengan fallback otomatis.',
    created_at: new Date(Date.now() - 3600 * 1000 * 24).toISOString(),
    updated_at: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
  },
];

function getStoredLaporan(): LaporanUser[] {
  try {
    const raw = localStorage.getItem(LS_KEY_LAPORAN);
    if (!raw) {
      localStorage.setItem(LS_KEY_LAPORAN, JSON.stringify(SEED_LAPORAN));
      return SEED_LAPORAN;
    }
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : SEED_LAPORAN;
  } catch {
    return SEED_LAPORAN;
  }
}

function saveStoredLaporan(list: LaporanUser[]): void {
  try {
    localStorage.setItem(LS_KEY_LAPORAN, JSON.stringify(list));
  } catch {
    // Abaikan jika browser storage penuh/dibatasi
  }
}

function getStoredMaintenance(): MaintenanceItem[] {
  try {
    const raw = localStorage.getItem(LS_KEY_MAINTENANCE);
    if (!raw) {
      localStorage.setItem(LS_KEY_MAINTENANCE, JSON.stringify(SEED_MAINTENANCE));
      return SEED_MAINTENANCE;
    }
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : SEED_MAINTENANCE;
  } catch {
    return SEED_MAINTENANCE;
  }
}

function saveStoredMaintenance(list: MaintenanceItem[]): void {
  try {
    localStorage.setItem(LS_KEY_MAINTENANCE, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

// ----------------- LAPORAN OPERATIONS -----------------

export async function fetchLaporanList(): Promise<LaporanUser[]> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('laporan')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) {
        saveStoredLaporan(data as LaporanUser[]);
        return data as LaporanUser[];
      }
    } catch {
      // Fallback ke penyimpanan lokal
    }
  }
  return getStoredLaporan();
}

export async function createLaporan(input: {
  nama_pengirim: string;
  nama_instansi: string;
  kontak: string;
  topik: string;
  pesan: string;
}): Promise<LaporanUser> {
  const code = Math.floor(100 + Math.random() * 900);
  const newLaporan: LaporanUser = {
    id: `LAP-${code}`,
    nama_pengirim: input.nama_pengirim.trim(),
    nama_instansi: input.nama_instansi.trim(),
    kontak: input.kontak.trim(),
    topik: input.topik.trim(),
    pesan: input.pesan.trim(),
    status: 'baru',
    created_at: new Date().toISOString(),
  };

  // Simpan ke Supabase jika tabel siap
  if (supabase) {
    try {
      await supabase.from('laporan').insert({
        id: newLaporan.id,
        nama_pengirim: newLaporan.nama_pengirim,
        nama_instansi: newLaporan.nama_instansi,
        kontak: newLaporan.kontak,
        topik: newLaporan.topik,
        pesan: newLaporan.pesan,
        status: newLaporan.status,
        created_at: newLaporan.created_at,
      });
    } catch {
      // lanjut simpan lokal
    }
  }

  // Simpan ke local storage
  const current = getStoredLaporan();
  const updated = [newLaporan, ...current.filter((item) => item.id !== newLaporan.id)];
  saveStoredLaporan(updated);

  return newLaporan;
}

export async function updateLaporanStatus(
  id: string,
  status: LaporanStatus,
  catatanAdmin?: string
): Promise<void> {
  if (supabase) {
    try {
      await supabase
        .from('laporan')
        .update({
          status,
          ...(catatanAdmin !== undefined ? { catatan_admin: catatanAdmin } : {}),
        })
        .eq('id', id);
    } catch {
      // lanjut fallback
    }
  }

  const current = getStoredLaporan();
  const updated = current.map((item) => {
    if (item.id === id) {
      return {
        ...item,
        status,
        ...(catatanAdmin !== undefined ? { catatan_admin: catatanAdmin } : {}),
      };
    }
    return item;
  });
  saveStoredLaporan(updated);
}

export async function deleteLaporan(id: string): Promise<void> {
  if (supabase) {
    try {
      await supabase.from('laporan').delete().eq('id', id);
    } catch {
      // fallback
    }
  }
  const current = getStoredLaporan();
  saveStoredLaporan(current.filter((item) => item.id !== id));
}

// ----------------- MAINTENANCE OPERATIONS -----------------

export async function fetchMaintenanceList(): Promise<MaintenanceItem[]> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('maintenance')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) {
        saveStoredMaintenance(data as MaintenanceItem[]);
        return data as MaintenanceItem[];
      }
    } catch {
      // Fallback
    }
  }
  return getStoredMaintenance();
}

export async function createMaintenance(input: {
  laporan_id?: string | null;
  laporan_pengirim?: string;
  judul: string;
  deskripsi: string;
  status?: MaintenanceStatus;
  solusi?: string;
}): Promise<MaintenanceItem> {
  const code = Math.floor(100 + Math.random() * 900);
  const now = new Date().toISOString();
  const newMnt: MaintenanceItem = {
    id: `MNT-${code}`,
    laporan_id: input.laporan_id || null,
    laporan_pengirim: input.laporan_pengirim || undefined,
    judul: input.judul.trim(),
    deskripsi: input.deskripsi.trim(),
    status: input.status || 'belum_dilakukan',
    solusi: input.solusi?.trim() || '',
    created_at: now,
    updated_at: now,
  };

  if (supabase) {
    try {
      await supabase.from('maintenance').insert({
        id: newMnt.id,
        laporan_id: newMnt.laporan_id,
        laporan_pengirim: newMnt.laporan_pengirim,
        judul: newMnt.judul,
        deskripsi: newMnt.deskripsi,
        status: newMnt.status,
        solusi: newMnt.solusi,
        created_at: newMnt.created_at,
        updated_at: newMnt.updated_at,
      });
    } catch {
      // fallback
    }
  }

  const current = getStoredMaintenance();
  saveStoredMaintenance([newMnt, ...current]);

  // Jika dibuat dari laporan tertentu, update status laporan terkait menjadi 'dalam_penanganan'
  if (input.laporan_id) {
    await updateLaporanStatus(
      input.laporan_id,
      'dalam_penanganan',
      `Ditindaklanjuti pada tugas maintenance [${newMnt.id}]: ${newMnt.judul}`
    );
  }

  return newMnt;
}

export async function updateMaintenanceStatus(
  id: string,
  status: MaintenanceStatus,
  solusi?: string
): Promise<void> {
  const now = new Date().toISOString();
  const current = getStoredMaintenance();
  const item = current.find((m) => m.id === id);

  if (supabase) {
    try {
      await supabase
        .from('maintenance')
        .update({
          status,
          ...(solusi !== undefined ? { solusi: solusi.trim() } : {}),
          updated_at: now,
        })
        .eq('id', id);
    } catch {
      // fallback
    }
  }

  const updated = current.map((m) => {
    if (m.id === id) {
      return {
        ...m,
        status,
        ...(solusi !== undefined ? { solusi: solusi.trim() } : {}),
        updated_at: now,
      };
    }
    return m;
  });
  saveStoredMaintenance(updated);

  // Jika maintenance selesai dan ditautkan ke laporan, update laporan menjadi 'selesai'
  if (status === 'selesai' && item?.laporan_id) {
    await updateLaporanStatus(
      item.laporan_id,
      'selesai',
      solusi?.trim()
        ? `Selesai ditangani: ${solusi.trim()}`
        : `Telah diselesaikan oleh admin via maintenance [${id}].`
    );
  }
}

export async function deleteMaintenance(id: string): Promise<void> {
  if (supabase) {
    try {
      await supabase.from('maintenance').delete().eq('id', id);
    } catch {
      // fallback
    }
  }
  const current = getStoredMaintenance();
  saveStoredMaintenance(current.filter((item) => item.id !== id));
}
