import { useState, useEffect, useMemo, type FormEvent } from 'react';
import {
  ShieldCheck,
  Server,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertCircle,
  FileText,
  Users,
  HardDrive,
  MessageSquare,
  Wrench,
  Plus,
  Search,
  Check,
  Clock,
  ArrowRight,
  Trash2,
  X,
  Menu,
} from 'lucide-react';
import type {
  AturanPakai,
  Faskes,
  NotifikasiItem,
  Obat,
  LaporanUser,
  LaporanStatus,
  MaintenanceItem,
  MaintenanceStatus,
} from '../types';
import {
  fetchLaporanList,
  fetchMaintenanceList,
  createMaintenance,
  updateMaintenanceStatus,
  deleteMaintenance,
  updateLaporanStatus,
  deleteLaporan,
} from '../lib/laporanService';

interface AdminPageProps {
  userEmail: string;
  faskesList: Faskes[];
  obatList: Obat[];
  aturanList: AturanPakai[];
  notifications: NotifikasiItem[];
  onRefreshMasterData: () => Promise<void>;
  onSignOut: () => void;
  onNotify: (input: {
    kategori: 'sistem';
    judul: string;
    pesan: string;
    tone: 'success' | 'error' | 'info';
  }) => void;
}

type AdminTab = 'laporan' | 'maintenance' | 'system';

export function AdminPage({
  userEmail,
  faskesList,
  obatList,
  aturanList,
  notifications,
  onRefreshMasterData,
  onSignOut,
  onNotify,
}: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('laporan');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [laporanList, setLaporanList] = useState<LaporanUser[]>([]);
  const [maintenanceList, setMaintenanceList] = useState<MaintenanceItem[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const [searchLaporan, setSearchLaporan] = useState('');
  const [filterLaporanStatus, setFilterLaporanStatus] = useState<string>('semua');

  const [searchMnt, setSearchMnt] = useState('');
  const [filterMntStatus, setFilterMntStatus] = useState<string>('semua');

  const [showMntModal, setShowMntModal] = useState(false);
  const [mntJudul, setMntJudul] = useState('');
  const [mntLaporanId, setMntLaporanId] = useState<string>('');
  const [mntLaporanPengirim, setMntLaporanPengirim] = useState<string>('');
  const [mntDeskripsi, setMntDeskripsi] = useState('');
  const [mntStatus, setMntStatus] = useState<MaintenanceStatus>('sedang_diproses');
  const [mntSolusi, setMntSolusi] = useState('');
  const [savingMnt, setSavingMnt] = useState(false);

  const [resolvingMnt, setResolvingMnt] = useState<MaintenanceItem | null>(null);
  const [resolusiText, setResolusiText] = useState('');

  const [pendingDelete, setPendingDelete] = useState<{
    type: 'laporan' | 'maintenance';
    id: string;
    label: string;
  } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const [checkingDb, setCheckingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [clearingCache, setClearingCache] = useState(false);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastSent, setBroadcastSent] = useState(false);

  async function loadAllData() {
    setLoadingData(true);
    try {
      const [laps, mnts] = await Promise.all([
        fetchLaporanList(),
        fetchMaintenanceList(),
      ]);
      setLaporanList(laps);
      setMaintenanceList(mnts);
    } catch {
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    loadAllData();
  }, []);

  const newReportsCount = useMemo(
    () => laporanList.filter((l) => l.status === 'baru').length,
    [laporanList]
  );
  const pendingMntCount = useMemo(
    () => maintenanceList.filter((m) => m.status !== 'selesai').length,
    [maintenanceList]
  );

  const filteredLaporan = useMemo(() => {
    return laporanList.filter((item) => {
      const matchStatus =
        filterLaporanStatus === 'semua' || item.status === filterLaporanStatus;
      const q = searchLaporan.toLowerCase();
      const matchQuery =
        !q ||
        item.nama_pengirim.toLowerCase().includes(q) ||
        item.nama_instansi.toLowerCase().includes(q) ||
        item.topik.toLowerCase().includes(q) ||
        item.pesan.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [laporanList, filterLaporanStatus, searchLaporan]);

  const filteredMaintenance = useMemo(() => {
    return maintenanceList.filter((item) => {
      const matchStatus =
        filterMntStatus === 'semua' || item.status === filterMntStatus;
      const q = searchMnt.toLowerCase();
      const matchQuery =
        !q ||
        item.judul.toLowerCase().includes(q) ||
        item.deskripsi.toLowerCase().includes(q) ||
        (item.solusi && item.solusi.toLowerCase().includes(q)) ||
        item.id.toLowerCase().includes(q) ||
        (item.laporan_id && item.laporan_id.toLowerCase().includes(q));
      return matchStatus && matchQuery;
    });
  }, [maintenanceList, filterMntStatus, searchMnt]);

  function handleTindakLanjutiLaporan(lap: LaporanUser) {
    setMntJudul(`Penanganan: ${lap.topik}`);
    setMntLaporanId(lap.id);
    setMntLaporanPengirim(`${lap.nama_pengirim} (${lap.nama_instansi || 'Apotek'})`);
    setMntDeskripsi(
      `Laporan dari ${lap.nama_pengirim} (${lap.nama_instansi}):\n"${lap.pesan}"\n\nRencana tindakan perbaikan:`
    );
    setMntStatus('sedang_diproses');
    setMntSolusi('');
    setActiveTab('maintenance');
    setShowMntModal(true);
  }

  function handleOpenNewMaintenance() {
    setMntJudul('');
    setMntLaporanId('');
    setMntLaporanPengirim('');
    setMntDeskripsi('');
    setMntStatus('belum_dilakukan');
    setMntSolusi('');
    setShowMntModal(true);
  }

  async function handleSaveMaintenance(e: FormEvent) {
    e.preventDefault();
    if (!mntJudul.trim() || !mntDeskripsi.trim()) return;

    setSavingMnt(true);
    try {
      const created = await createMaintenance({
        laporan_id: mntLaporanId.trim() || null,
        laporan_pengirim: mntLaporanPengirim.trim() || undefined,
        judul: mntJudul.trim(),
        deskripsi: mntDeskripsi.trim(),
        status: mntStatus,
        solusi: mntSolusi.trim() || undefined,
      });

      setShowMntModal(false);
      await loadAllData();

      onNotify({
        kategori: 'sistem',
        judul: 'Tugas Maintenance Dibuat',
        pesan: `Tugas maintenance [${created.id}] berhasil ditambahkan ke antrean sistem.`,
        tone: 'success',
      });
    } catch {
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal Menyimpan',
        pesan: 'Terjadi kesalahan saat menyimpan tugas maintenance.',
        tone: 'error',
      });
    } finally {
      setSavingMnt(false);
    }
  }

  async function handleQuickStatusChange(id: string, newStatus: MaintenanceStatus) {
    if (newStatus === 'selesai') {
      const target = maintenanceList.find((m) => m.id === id);
      if (target) {
        setResolvingMnt(target);
        setResolusiText(target.solusi || '');
        return;
      }
    }

    try {
      await updateMaintenanceStatus(id, newStatus);
      await loadAllData();
      onNotify({
        kategori: 'sistem',
        judul: 'Status Maintenance Diperbarui',
        pesan: `Status tugas ${id} diubah menjadi: ${formatStatusMnt(newStatus)}.`,
        tone: 'info',
      });
    } catch {
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal Memperbarui Status',
        pesan: 'Tidak dapat memperbarui status maintenance.',
        tone: 'error',
      });
    }
  }

  async function handleConfirmResolveMnt(e: FormEvent) {
    e.preventDefault();
    if (!resolvingMnt) return;

    try {
      await updateMaintenanceStatus(resolvingMnt.id, 'selesai', resolusiText.trim());
      setResolvingMnt(null);
      setResolusiText('');
      await loadAllData();

      onNotify({
        kategori: 'sistem',
        judul: 'Maintenance Selesai Ditangani',
        pesan: `Tugas [${resolvingMnt.id}] ditandai selesai beserta laporan terkait.`,
        tone: 'success',
      });
    } catch {
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal Memperbarui',
        pesan: 'Tidak dapat menandai tugas sebagai selesai.',
        tone: 'error',
      });
    }
  }

  function handleDeleteMaintenance(id: string) {
    const target = maintenanceList.find((m) => m.id === id);
    setPendingDelete({
      type: 'maintenance',
      id,
      label: target ? `[${target.id}] ${target.judul}` : id,
    });
  }

  async function handleUpdateLaporanStatus(id: string, status: LaporanStatus) {
    try {
      await updateLaporanStatus(id, status);
      await loadAllData();
      onNotify({
        kategori: 'sistem',
        judul: 'Status Laporan Diperbarui',
        pesan: `Status laporan ${id} berhasil diubah ke: ${formatStatusLap(status)}.`,
        tone: 'info',
      });
    } catch {
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal Memperbarui Status',
        pesan: 'Tidak dapat memperbarui status laporan.',
        tone: 'error',
      });
    }
  }

  function handleDeleteLaporan(id: string) {
    const target = laporanList.find((l) => l.id === id);
    setPendingDelete({
      type: 'laporan',
      id,
      label: target ? `[${target.id}] ${target.topik}` : id,
    });
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeletingItem(true);
    try {
      if (pendingDelete.type === 'maintenance') {
        await deleteMaintenance(pendingDelete.id);
        await loadAllData();
        onNotify({
          kategori: 'sistem',
          judul: 'Maintenance Dihapus',
          pesan: `Tugas ${pendingDelete.id} berhasil dihapus.`,
          tone: 'info',
        });
      } else {
        await deleteLaporan(pendingDelete.id);
        await loadAllData();
        onNotify({
          kategori: 'sistem',
          judul: 'Laporan Dihapus',
          pesan: `Laporan ${pendingDelete.id} telah dihapus.`,
          tone: 'info',
        });
      }
      setPendingDelete(null);
    } catch {
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal Menghapus Data',
        pesan: 'Terjadi kendala saat menghapus data. Coba lagi.',
        tone: 'error',
      });
    } finally {
      setDeletingItem(false);
    }
  }

  async function handlePingDatabase() {
    setCheckingDb(true);
    try {
      await onRefreshMasterData();
      setDbStatus('ok');
      onNotify({
        kategori: 'sistem',
        judul: 'Koneksi Database Normal',
        pesan: 'Berhasil terhubung ke server Supabase dan memuat data master.',
        tone: 'success',
      });
    } catch {
      setDbStatus('error');
      onNotify({
        kategori: 'sistem',
        judul: 'Koneksi Database Gagal',
        pesan: 'Tidak dapat menyinkronkan data dengan Supabase.',
        tone: 'error',
      });
    } finally {
      setCheckingDb(false);
    }
  }

  function handleClearLocalStorage() {
    setClearingCache(true);
    try {
      const keysToKeep = [
        'suaraetiket_consent',
        'suaraetiket_laporan_list',
        'suaraetiket_maintenance_list',
      ];
      const backup: Record<string, string> = {};
      for (const k of keysToKeep) {
        const val = localStorage.getItem(k);
        if (val) backup[k] = val;
      }
      localStorage.clear();
      for (const [k, v] of Object.entries(backup)) {
        localStorage.setItem(k, v);
      }
      onNotify({
        kategori: 'sistem',
        judul: 'Cache Lokal Dibersihkan',
        pesan: 'Penyimpanan lokal browser berhasil dibersihkan tanpa menghapus daftar laporan & maintenance.',
        tone: 'success',
      });
    } catch {
      onNotify({
        kategori: 'sistem',
        judul: 'Gagal Membersihkan Cache',
        pesan: 'Penyimpanan lokal dibatasi oleh browser.',
        tone: 'error',
      });
    } finally {
      setClearingCache(false);
    }
  }

  function handleSendBroadcast(e: React.FormEvent) {
    e.preventDefault();
    if (!broadcastText.trim()) return;
    setBroadcastSent(true);
    onNotify({
      kategori: 'sistem',
      judul: 'Pengumuman Sistem Dikirim',
      pesan: broadcastText.trim(),
      tone: 'success',
    });
    setBroadcastText('');
    setTimeout(() => setBroadcastSent(false), 4000);
  }

  function formatStatusLap(st: LaporanStatus) {
    switch (st) {
      case 'baru':
        return 'Baru Masuk';
      case 'dalam_penanganan':
        return 'Dalam Penanganan';
      case 'selesai':
        return 'Selesai';
    }
  }

  function formatStatusMnt(st: MaintenanceStatus) {
    switch (st) {
      case 'belum_dilakukan':
        return 'Belum Dilakukan';
      case 'sedang_diproses':
        return 'Sedang Diproses';
      case 'selesai':
        return 'Selesai';
    }
  }

  return (
    <div className="ws-shell">
      {drawerOpen && (
        <div
          className="ws-drawer-backdrop no-print"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside
        className={`ws-sidebar no-print ${drawerOpen ? 'is-open' : ''}`}
        aria-label="Menu Administrator"
      >
        <div className="ws-sidebar-head">
          <div className="brand-link">
            <ShieldCheck size={24} style={{ color: 'var(--primary)' }} />
            <span className="brand-wordmark">Admin Panel</span>
          </div>
          <button
            type="button"
            className="ws-drawer-close"
            aria-label="Tutup menu admin"
            onClick={() => setDrawerOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="ws-nav-group" aria-label="Navigasi admin">
          <span className="ws-nav-label">Menu Admin</span>

          <button
            type="button"
            className={`ws-nav-item ${activeTab === 'laporan' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('laporan');
              setDrawerOpen(false);
            }}
          >
            <MessageSquare size={18} aria-hidden="true" />
            <span className="ws-nav-text">Laporan Masuk</span>
            {newReportsCount > 0 && (
              <span className="admin-count-pill" title={`${newReportsCount} laporan baru`}>
                {newReportsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`ws-nav-item ${activeTab === 'maintenance' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('maintenance');
              setDrawerOpen(false);
            }}
          >
            <Wrench size={18} aria-hidden="true" />
            <span className="ws-nav-text">Maintenance</span>
            {pendingMntCount > 0 && (
              <span className="admin-count-pill is-amber" title={`${pendingMntCount} maintenance aktif`}>
                {pendingMntCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`ws-nav-item ${activeTab === 'system' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('system');
              setDrawerOpen(false);
            }}
          >
            <Server size={18} aria-hidden="true" />
            <span className="ws-nav-text">Utilitas Server</span>
          </button>
        </nav>

        <div className="ws-sidebar-foot">
          <button type="button" className="ws-nav-item is-logout" onClick={onSignOut}>
            <LogOut size={18} aria-hidden="true" />
            <span className="ws-nav-text">Keluar Admin</span>
          </button>
        </div>
      </aside>

      <div className="ws-main">
        <header className="ws-header no-print">
          <div className="ws-header-left">
            <button
              type="button"
              className="ws-menu-toggle"
              aria-label="Buka menu navigasi admin"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="ws-identity">
              <strong className="ws-pharmacy-name">Portal Administrator Sistem</strong>
              <span className="ws-pharmacist-name">{userEmail}</span>
            </div>
          </div>
        </header>

        <main className="ws-content" id="konten-utama">
          <div className="ws-page-head">
            <h1>Pusat Kontrol, Laporan &amp; Maintenance Sistem</h1>
            <p className="muted-sm">
              Kelola laporan keluhan dan saran dari apoteker, serta jadwalkan tindakan pemeliharaan (maintenance) untuk menyelesaikan permasalahan platform.
            </p>
          </div>

          <div className="admin-tabs-nav" role="tablist" aria-label="Tab Administrator">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'laporan'}
              className={`admin-tab-btn ${activeTab === 'laporan' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('laporan')}
            >
              <MessageSquare size={16} />
              <span>Laporan Masuk Pengguna</span>
              {newReportsCount > 0 ? (
                <span className="admin-count-pill">{newReportsCount} Baru</span>
              ) : (
                <span className="admin-count-pill is-muted">{laporanList.length}</span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'maintenance'}
              className={`admin-tab-btn ${activeTab === 'maintenance' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('maintenance')}
            >
              <Wrench size={16} />
              <span>Manajemen Maintenance</span>
              {pendingMntCount > 0 ? (
                <span className="admin-count-pill is-amber">{pendingMntCount} Berjalan</span>
              ) : (
                <span className="admin-count-pill is-muted">{maintenanceList.length}</span>
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'system'}
              className={`admin-tab-btn ${activeTab === 'system' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('system')}
            >
              <Server size={16} />
              <span>Status &amp; Utilitas Server</span>
            </button>
          </div>

          {activeTab === 'laporan' && (
            <div className="stack-lg">
              <section className="card ws-card" aria-labelledby="report-head-title">
                <div className="admin-toolbar-row">
                  <div>
                    <h2 id="report-head-title" style={{ margin: 0 }}>
                      Daftar Laporan Masuk ({filteredLaporan.length})
                    </h2>
                    <p className="muted-xs" style={{ marginTop: '0.2rem' }}>
                      Laporan kendala audio, naskah bahasa daerah, atau saran cetak QR yang dikirimkan apoteker melalui halaman Kontak.
                    </p>
                  </div>

                  <div className="admin-filter-group">
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterLaporanStatus === 'semua' ? 'is-active' : ''}`}
                      onClick={() => setFilterLaporanStatus('semua')}
                    >
                      Semua ({laporanList.length})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterLaporanStatus === 'baru' ? 'is-active' : ''}`}
                      onClick={() => setFilterLaporanStatus('baru')}
                    >
                      Baru ({laporanList.filter((l) => l.status === 'baru').length})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterLaporanStatus === 'dalam_penanganan' ? 'is-active' : ''}`}
                      onClick={() => setFilterLaporanStatus('dalam_penanganan')}
                    >
                      Dalam Penanganan ({laporanList.filter((l) => l.status === 'dalam_penanganan').length})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterLaporanStatus === 'selesai' ? 'is-active' : ''}`}
                      onClick={() => setFilterLaporanStatus('selesai')}
                    >
                      Selesai ({laporanList.filter((l) => l.status === 'selesai').length})
                    </button>
                  </div>
                </div>

                <div style={{ marginBottom: '1.25rem', maxWidth: '420px' }}>
                  <div className="field" style={{ margin: 0 }}>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <Search
                        size={15}
                        style={{ position: 'absolute', left: '10px', color: 'var(--ink-muted)' }}
                      />
                      <input
                        type="text"
                        placeholder="Cari pengirim, apotek, topik, atau kata kunci…"
                        value={searchLaporan}
                        onChange={(e) => setSearchLaporan(e.target.value)}
                        style={{ paddingLeft: '32px' }}
                      />
                    </div>
                  </div>
                </div>

                {filteredLaporan.length === 0 ? (
                  <div className="empty-state" style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
                    <p className="muted-sm">
                      {loadingData ? 'Memuat data laporan…' : 'Tidak ada laporan yang sesuai dengan filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="stack-md">
                    {filteredLaporan.map((lap) => {
                      const isBaru = lap.status === 'baru';
                      const isProses = lap.status === 'dalam_penanganan';
                      const isSelesai = lap.status === 'selesai';

                      return (
                        <div key={lap.id} className="admin-item-card">
                          <div className="admin-card-head-row">
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: '1.02rem', color: 'var(--forest)' }}>
                                  {lap.topik}
                                </strong>
                                <span className="mono muted-xs">[{lap.id}]</span>
                              </div>
                              <p className="muted-xs" style={{ marginTop: '0.2rem' }}>
                                Dari: <strong>{lap.nama_pengirim}</strong> — {lap.nama_instansi || 'Apotek'} · Kontak: {lap.kontak}
                              </p>
                            </div>

                            <span
                              className={`admin-status-badge ${
                                isBaru
                                  ? 'badge-baru'
                                  : isProses
                                    ? 'badge-proses'
                                    : 'badge-selesai'
                              }`}
                            >
                              {isBaru && <Clock size={12} />}
                              {isProses && <Wrench size={12} />}
                              {isSelesai && <Check size={12} />}
                              {formatStatusLap(lap.status)}
                            </span>
                          </div>

                          <div style={{ background: 'var(--bg-tint)', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
                            <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.55, color: 'var(--ink)' }}>
                              "{lap.pesan}"
                            </p>
                          </div>

                          {lap.catatan_admin && (
                            <div className="admin-linked-box">
                              <strong>Tindak Lanjut Admin:</strong> {lap.catatan_admin}
                            </div>
                          )}

                          <div className="admin-action-row">
                            <span className="muted-xs">
                              Diterima: {new Date(lap.created_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                            </span>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              {!isSelesai && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-xs"
                                  onClick={() => handleTindakLanjutiLaporan(lap)}
                                  title="Buat tugas maintenance baru dari laporan ini"
                                >
                                  <Wrench size={13} />
                                  <span>Tindak Lanjuti di Maintenance</span>
                                </button>
                              )}

                              <select
                                className="field-select-xs"
                                value={lap.status}
                                onChange={(e) =>
                                  handleUpdateLaporanStatus(lap.id, e.target.value as LaporanStatus)
                                }
                                style={{
                                  fontSize: '0.8rem',
                                  padding: '0.3rem 0.6rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border)',
                                }}
                              >
                                <option value="baru">Status: Baru</option>
                                <option value="dalam_penanganan">Status: Dalam Penanganan</option>
                                <option value="selesai">Status: Selesai</option>
                              </select>

                              <button
                                type="button"
                                className="btn btn-outline btn-xs"
                                onClick={() => handleDeleteLaporan(lap.id)}
                                title="Hapus laporan"
                                style={{ color: 'var(--danger-ink)' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'maintenance' && (
            <div className="stack-lg">
              <section className="card ws-card" aria-labelledby="mnt-head-title">
                <div className="admin-toolbar-row">
                  <div>
                    <h2 id="mnt-head-title" style={{ margin: 0 }}>
                      Jadwal &amp; Penanganan Maintenance ({filteredMaintenance.length})
                    </h2>
                    <p className="muted-xs" style={{ marginTop: '0.2rem' }}>
                      Kelola pemeliharaan sistem, perbaikan bug audio/QR, atau penambahan fitur baru berdasarkan laporan permasalahan dari pengguna.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleOpenNewMaintenance}
                  >
                    <Plus size={15} />
                    <span>Tambah Maintenance Baru</span>
                  </button>
                </div>

                <div className="admin-toolbar-row" style={{ marginTop: '0.5rem' }}>
                  <div style={{ minWidth: '280px', flex: '1 1 280px', maxWidth: '420px' }}>
                    <div className="field" style={{ margin: 0 }}>
                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <Search
                          size={15}
                          style={{ position: 'absolute', left: '10px', color: 'var(--ink-muted)' }}
                        />
                        <input
                          type="text"
                          placeholder="Cari judul maintenance atau solusi…"
                          value={searchMnt}
                          onChange={(e) => setSearchMnt(e.target.value)}
                          style={{ paddingLeft: '32px' }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="admin-filter-group">
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterMntStatus === 'semua' ? 'is-active' : ''}`}
                      onClick={() => setFilterMntStatus('semua')}
                    >
                      Semua ({maintenanceList.length})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterMntStatus === 'belum_dilakukan' ? 'is-active' : ''}`}
                      onClick={() => setFilterMntStatus('belum_dilakukan')}
                    >
                      Belum Dilakukan ({maintenanceList.filter((m) => m.status === 'belum_dilakukan').length})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterMntStatus === 'sedang_diproses' ? 'is-active' : ''}`}
                      onClick={() => setFilterMntStatus('sedang_diproses')}
                    >
                      Sedang Diproses ({maintenanceList.filter((m) => m.status === 'sedang_diproses').length})
                    </button>
                    <button
                      type="button"
                      className={`admin-filter-btn ${filterMntStatus === 'selesai' ? 'is-active' : ''}`}
                      onClick={() => setFilterMntStatus('selesai')}
                    >
                      Selesai ({maintenanceList.filter((m) => m.status === 'selesai').length})
                    </button>
                  </div>
                </div>

                {filteredMaintenance.length === 0 ? (
                  <div className="empty-state" style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
                    <p className="muted-sm">
                      {loadingData
                        ? 'Memuat tugas maintenance…'
                        : 'Belum ada tugas maintenance yang terdaftar untuk filter ini.'}
                    </p>
                    {!loadingData && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handleOpenNewMaintenance}
                        style={{ marginTop: '0.75rem' }}
                      >
                        <Plus size={14} />
                        <span>Buat Tugas Maintenance Baru</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="stack-md">
                    {filteredMaintenance.map((mnt) => {
                      const isBelum = mnt.status === 'belum_dilakukan';
                      const isProses = mnt.status === 'sedang_diproses';
                      const isSelesai = mnt.status === 'selesai';

                      return (
                        <div key={mnt.id} className="admin-item-card">
                          <div className="admin-card-head-row">
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <strong style={{ fontSize: '1.05rem', color: 'var(--forest)' }}>
                                  {mnt.judul}
                                </strong>
                                <span className="mono muted-xs">[{mnt.id}]</span>
                              </div>

                              {mnt.laporan_id && (
                                <p className="muted-xs" style={{ marginTop: '0.2rem', color: 'var(--primary)' }}>
                                  📌 Menindaklanjuti Laporan Pengguna: <strong>{mnt.laporan_id}</strong>
                                  {mnt.laporan_pengirim ? ` — ${mnt.laporan_pengirim}` : ''}
                                </p>
                              )}
                            </div>

                            <span
                              className={`admin-status-badge ${
                                isBelum
                                  ? 'badge-pending'
                                  : isProses
                                    ? 'badge-proses'
                                    : 'badge-selesai'
                              }`}
                            >
                              {isBelum && <Clock size={12} />}
                              {isProses && <Wrench size={12} />}
                              {isSelesai && <Check size={12} />}
                              {formatStatusMnt(mnt.status)}
                            </span>
                          </div>

                          <div>
                            <span className="muted-xs" style={{ fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                              Rencana Tindakan / Permasalahan:
                            </span>
                            <p style={{ margin: 0, fontSize: '0.92rem', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                              {mnt.deskripsi}
                            </p>
                          </div>

                          {mnt.solusi && (
                            <div className="admin-solution-box">
                              <strong>Solusi &amp; Hasil Penanganan:</strong> {mnt.solusi}
                            </div>
                          )}

                          <div className="admin-action-row">
                            <span className="muted-xs">
                              Diperbarui: {new Date(mnt.updated_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
                            </span>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              {isBelum && (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-xs"
                                  onClick={() => handleQuickStatusChange(mnt.id, 'sedang_diproses')}
                                  title="Mulai pengerjaan maintenance ini"
                                >
                                  <ArrowRight size={13} />
                                  <span>Mulai Proses</span>
                                </button>
                              )}

                              {!isSelesai && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-xs"
                                  onClick={() => {
                                    setResolvingMnt(mnt);
                                    setResolusiText(mnt.solusi || '');
                                  }}
                                  title="Tandai tugas ini sudah selesai dikerjakan"
                                >
                                  <CheckCircle2 size={13} />
                                  <span>Tandai Selesai</span>
                                </button>
                              )}

                              <select
                                className="field-select-xs"
                                value={mnt.status}
                                onChange={(e) =>
                                  handleQuickStatusChange(mnt.id, e.target.value as MaintenanceStatus)
                                }
                                style={{
                                  fontSize: '0.8rem',
                                  padding: '0.3rem 0.6rem',
                                  borderRadius: '6px',
                                  border: '1px solid var(--border)',
                                }}
                              >
                                <option value="belum_dilakukan">Belum Dilakukan</option>
                                <option value="sedang_diproses">Sedang Diproses</option>
                                <option value="selesai">Selesai</option>
                              </select>

                              <button
                                type="button"
                                className="btn btn-outline btn-xs"
                                onClick={() => handleDeleteMaintenance(mnt.id)}
                                title="Hapus tugas maintenance"
                                style={{ color: 'var(--danger-ink)' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'system' && (
            <div className="stack-lg">
              <section className="card ws-card" aria-labelledby="rekap-section-title">
                <div className="section-card-head">
                  <FileText size={20} aria-hidden="true" />
                  <h2 id="rekap-section-title">Rekapitulasi Platform &amp; Log Aktivitas</h2>
                </div>

                <div className="kpi-strip admin-kpi-strip" style={{ marginTop: '0.75rem', marginBottom: '0.5rem' }}>
                  <div className="kpi-item">
                    <span className="kpi-label">Faskes / Apotek</span>
                    <strong className="kpi-value">{faskesList.length}</strong>
                    <span className="kpi-meta">Instansi terdaftar</span>
                  </div>
                  <div className="kpi-item">
                    <span className="kpi-label">Katalog Obat</span>
                    <strong className="kpi-value">{obatList.length}</strong>
                    <span className="kpi-meta">Item obat aktif</span>
                  </div>
                  <div className="kpi-item">
                    <span className="kpi-label">Paket Aturan</span>
                    <strong className="kpi-value">{aturanList.length}</strong>
                    <span className="kpi-meta">Aturan 4 bahasa</span>
                  </div>
                  <div className="kpi-item">
                    <span className="kpi-label">Laporan Masuk</span>
                    <strong className="kpi-value">{laporanList.length}</strong>
                    <span className="kpi-meta">{newReportsCount} belum selesai</span>
                  </div>
                  <div className="kpi-item">
                    <span className="kpi-label">Tugas Maintenance</span>
                    <strong className="kpi-value">{maintenanceList.length}</strong>
                    <span className="kpi-meta">{pendingMntCount} sedang berjalan</span>
                  </div>
                  <div className="kpi-item">
                    <span className="kpi-label">Log Notifikasi</span>
                    <strong className="kpi-value">{notifications.length}</strong>
                    <span className="kpi-meta">Pencatatan siaran</span>
                  </div>
                </div>

                <div style={{ marginTop: '1.1rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
                  <div className="panel-title-row" style={{ marginBottom: '0.6rem' }}>
                    <strong style={{ fontSize: '0.94rem', color: 'var(--forest)' }}>
                      Daftar Faskes / Apotek Terdaftar ({faskesList.length})
                    </strong>
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={onRefreshMasterData}
                    >
                      <RefreshCw size={13} aria-hidden="true" />
                      <span>Segarkan</span>
                    </button>
                  </div>
                  {faskesList.length === 0 ? (
                    <p className="muted-sm">Belum ada faskes terdaftar.</p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Kode Faskes</th>
                            <th>Nama Faskes / Apotek</th>
                          </tr>
                        </thead>
                        <tbody>
                          {faskesList.map((f) => (
                            <tr key={f.id}>
                              <td className="mono">{f.kode_faskes}</td>
                              <td><strong>{f.nama}</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              <div className="profile-grid">
                <section className="card ws-card" aria-labelledby="maintenance-tools-title">
                  <div className="section-card-head">
                    <Server size={20} aria-hidden="true" />
                    <h2 id="maintenance-tools-title">Pemeliharaan &amp; Diagnostik Sistem</h2>
                  </div>

                  <div className="settings-list">
                    <div className="setting-row">
                      <div>
                        <strong>Konektivitas Database Supabase</strong>
                        <p className="muted-xs">Uji latensi dan sinkronisasi kueri tabel master.</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handlePingDatabase}
                        disabled={checkingDb}
                      >
                        <RefreshCw size={14} className={checkingDb ? 'animate-spin' : ''} />
                        <span>{checkingDb ? 'Menguji…' : 'Uji Koneksi'}</span>
                      </button>
                    </div>

                    {dbStatus === 'ok' && (
                      <div className="alert-ok" style={{ marginBlock: '0.5rem' }}>
                        <CheckCircle2 size={16} style={{ display: 'inline', marginRight: '6px' }} />
                        Koneksi Supabase aktif dan berjalan normal.
                      </div>
                    )}
                    {dbStatus === 'error' && (
                      <div className="alert-danger" style={{ marginBlock: '0.5rem' }}>
                        <AlertCircle size={16} style={{ display: 'inline', marginRight: '6px' }} />
                        Gagal menghubungi server Supabase.
                      </div>
                    )}

                    <div className="setting-row">
                      <div>
                        <strong>Penyimpanan Klien (Cache)</strong>
                        <p className="muted-xs">Hapus data draft lokal browser tanpa menghapus data laporan.</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handleClearLocalStorage}
                        disabled={clearingCache}
                      >
                        <HardDrive size={14} />
                        <span>Bersihkan Cache</span>
                      </button>
                    </div>

                    <div className="setting-row">
                      <div>
                        <strong>Status Layanan Audio &amp; TTS</strong>
                        <p className="muted-xs">Klip MP3 statis &amp; cadangan suara perangkat siap.</p>
                      </div>
                      <span className="status-ok">Optimal</span>
                    </div>
                  </div>
                </section>

                <section className="card ws-card" aria-labelledby="broadcast-title">
                  <div className="section-card-head">
                    <Users size={20} aria-hidden="true" />
                    <h2 id="broadcast-title">Pengumuman &amp; Siaran Sistem</h2>
                  </div>

                  <form className="stack-md" onSubmit={handleSendBroadcast} style={{ marginTop: '0.5rem' }}>
                    <div className="field">
                      <label htmlFor="broadcast-input">Pesan Broadcast untuk Apoteker</label>
                      <textarea
                        id="broadcast-input"
                        value={broadcastText}
                        onChange={(e) => setBroadcastText(e.target.value)}
                        placeholder="Contoh: Pemeliharaan server dijadwalkan pukul 00.00 WIB untuk penambahan bahasa daerah…"
                        required
                      />
                    </div>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Kirim Pengumuman
                    </button>
                    {broadcastSent && (
                      <p className="muted-xs" style={{ color: 'var(--ok-ink)', fontWeight: 600 }}>
                        Pengumuman berhasil disiarkan ke pusat notifikasi.
                      </p>
                    )}
                  </form>
                </section>
              </div>
            </div>
          )}

          {showMntModal && (
            <div className="qr-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-mnt-title">
              <div className="qr-modal-card" style={{ maxWidth: '580px', width: '100%' }}>
                <div className="qr-modal-head">
                  <div>
                    <h2 id="modal-mnt-title">Tambah Tugas Maintenance Baru</h2>
                    <p className="muted-xs" style={{ marginTop: '0.2rem' }}>
                      Catat rencana perbaikan atau pemeliharaan sistem untuk menyelesaikan kendala.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setShowMntModal(false)}
                    aria-label="Tutup dialog"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form className="stack-md" onSubmit={handleSaveMaintenance}>
                  {mntLaporanId && (
                    <div className="admin-linked-box">
                      <strong>Menindaklanjuti Laporan:</strong> [{mntLaporanId}] {mntLaporanPengirim}
                    </div>
                  )}

                  <div className="field">
                    <label htmlFor="input-mnt-judul">Judul Tugas / Pekerjaan Maintenance *</label>
                    <input
                      id="input-mnt-judul"
                      type="text"
                      value={mntJudul}
                      onChange={(e) => setMntJudul(e.target.value)}
                      placeholder="Contoh: Penambahan Bahasa Minang / Perbaikan Margin Printer QR"
                      required
                    />
                  </div>

                  <div className="form-pair">
                    <div className="field">
                      <label htmlFor="input-mnt-status">Status Pengerjaan</label>
                      <select
                        id="input-mnt-status"
                        value={mntStatus}
                        onChange={(e) => setMntStatus(e.target.value as MaintenanceStatus)}
                      >
                        <option value="belum_dilakukan">Belum Dilakukan</option>
                        <option value="sedang_diproses">Sedang Diproses</option>
                        <option value="selesai">Selesai</option>
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="input-mnt-link">Hubungkan ke Laporan User</label>
                      <select
                        id="input-mnt-link"
                        value={mntLaporanId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setMntLaporanId(id);
                          const lap = laporanList.find((l) => l.id === id);
                          if (lap) {
                            setMntLaporanPengirim(`${lap.nama_pengirim} (${lap.nama_instansi || 'Apotek'})`);
                          } else {
                            setMntLaporanPengirim('');
                          }
                        }}
                      >
                        <option value="">-- Tanpa Tautan Laporan --</option>
                        {laporanList.map((lap) => (
                          <option key={lap.id} value={lap.id}>
                            [{lap.id}] {lap.topik} — {lap.nama_pengirim}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="input-mnt-desc">Deskripsi Permasalahan &amp; Rencana Tindakan *</label>
                    <textarea
                      id="input-mnt-desc"
                      rows={4}
                      value={mntDeskripsi}
                      onChange={(e) => setMntDeskripsi(e.target.value)}
                      placeholder="Rincikan masalah yang dilaporkan dan tindakan teknis yang akan dilakukan…"
                      required
                    />
                  </div>

                  <div className="field">
                    <label htmlFor="input-mnt-solusi">Catatan Solusi / Penyelesaian (Opsional)</label>
                    <input
                      id="input-mnt-solusi"
                      type="text"
                      value={mntSolusi}
                      onChange={(e) => setMntSolusi(e.target.value)}
                      placeholder="Contoh: Modul audio baru ditambahkan ke database & server disinkronkan."
                    />
                  </div>

                  <div className="save-actions" style={{ marginTop: '0.5rem' }}>
                    <button type="submit" className="btn btn-primary" disabled={savingMnt}>
                      <Check size={15} />
                      <span>{savingMnt ? 'Menyimpan…' : 'Simpan Tugas Maintenance'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setShowMntModal(false)}
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {resolvingMnt && (
            <div className="qr-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-resolve-title">
              <div className="qr-modal-card" style={{ maxWidth: '520px', width: '100%' }}>
                <div className="qr-modal-head">
                  <div>
                    <h2 id="modal-resolve-title">Selesaikan Tugas Maintenance</h2>
                    <p className="muted-xs" style={{ marginTop: '0.2rem' }}>
                      Tugas [{resolvingMnt.id}]: {resolvingMnt.judul}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setResolvingMnt(null)}
                    aria-label="Tutup"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form className="stack-md" onSubmit={handleConfirmResolveMnt}>
                  <div className="alert-ok" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                      <CheckCircle2 size={16} />
                      <span>Konfirmasi Penyelesaian Masalah</span>
                    </div>
                    {resolvingMnt.laporan_id && (
                      <p className="muted-xs" style={{ marginTop: '0.35rem' }}>
                        Laporan terkait [<strong>{resolvingMnt.laporan_id}</strong>] juga akan otomatis ditandai sebagai <strong>Selesai</strong>.
                      </p>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="input-resolve-solusi">Tindakan / Solusi yang Diterapkan *</label>
                    <textarea
                      id="input-resolve-solusi"
                      rows={3}
                      value={resolusiText}
                      onChange={(e) => setResolusiText(e.target.value)}
                      placeholder="Ceritakan solusi yang telah diterapkan untuk menyelesaikan kendala ini…"
                      required
                    />
                  </div>

                  <div className="save-actions">
                    <button type="submit" className="btn btn-primary">
                      <Check size={15} />
                      <span>Tandai Selesai &amp; Perbarui Status</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setResolvingMnt(null)}
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {pendingDelete && (
            <div className="qr-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-delete-title">
              <div className="qr-modal-card" style={{ maxWidth: '460px', width: '100%' }}>
                <div className="qr-modal-head">
                  <div>
                    <h2 id="modal-delete-title">
                      {pendingDelete.type === 'maintenance' ? 'Hapus Tugas Maintenance' : 'Hapus Laporan Pengguna'}
                    </h2>
                    <p className="muted-xs" style={{ marginTop: '0.2rem' }}>
                      Tindakan ini tidak dapat dibatalkan.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setPendingDelete(null)}
                    aria-label="Tutup dialog"
                  >
                    <X size={18} />
                  </button>
                </div>

                <p className="muted-sm" style={{ margin: 0, color: 'var(--ink)' }}>
                  Yakin ingin menghapus <strong>{pendingDelete.label}</strong> dari daftar sistem?
                </p>

                <div className="save-actions">
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={handleConfirmDelete}
                    disabled={deletingItem}
                  >
                    <Trash2 size={15} />
                    <span>{deletingItem ? 'Menghapus…' : 'Ya, Hapus'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setPendingDelete(null)}
                    disabled={deletingItem}
                  >
                    Batal
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
