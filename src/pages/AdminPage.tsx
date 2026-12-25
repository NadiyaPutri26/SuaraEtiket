import { useState } from 'react';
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
} from 'lucide-react';
import type { AturanPakai, Faskes, NotifikasiItem, Obat } from '../types';

interface AdminPageProps {
  userEmail: string;
  faskesList: Faskes[];
  obatList: Obat[];
  aturanList: AturanPakai[];
  notifications: NotifikasiItem[];
  onRefreshMasterData: () => Promise<void>;
  onSignOut: () => void;
  onNotify: (input: { kategori: 'sistem'; judul: string; pesan: string; tone: 'success' | 'error' | 'info' }) => void;
}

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
  const [checkingDb, setCheckingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [clearingCache, setClearingCache] = useState(false);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastSent, setBroadcastSent] = useState(false);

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
      const keysToKeep = ['suaraetiket_consent'];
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
        pesan: 'Penyimpanan lokal browser berhasil dibersihkan tanpa menghapus izin cookie.',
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

  return (
    <div className="ws-shell">
      <aside className="ws-sidebar no-print" aria-label="Menu Administrator">
        <div className="ws-sidebar-head">
          <div className="brand-link">
            <ShieldCheck size={24} style={{ color: 'var(--primary)' }} />
            <span className="brand-wordmark">Admin Panel</span>
          </div>
        </div>

        <nav className="ws-nav-group" aria-label="Navigasi admin">
          <span className="ws-nav-label">Administrator</span>
          <div className="ws-nav-item is-active">
            <Server size={18} aria-hidden="true" />
            <span className="ws-nav-text">Maintenance &amp; Laporan</span>
          </div>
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
            <div className="ws-identity">
              <strong className="ws-pharmacy-name">Portal Administrator Sistem</strong>
              <span className="ws-pharmacist-name">{userEmail}</span>
            </div>
          </div>
          <div className="ws-header-right">
            <button type="button" className="btn btn-outline btn-xs" onClick={onSignOut}>
              <LogOut size={14} aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="ws-content" id="konten-utama">
          <div className="ws-page-head">
            <h1>Pusat Kontrol &amp; Laporan Sistem</h1>
            <p className="muted-sm">
              Halaman eksklusif administrator untuk pemeliharaan server, pemantauan status database, dan rekapitulasi aktivitas platform.
            </p>
          </div>

          <div className="stack-lg">
            {/* Laporan & Statistik */}
            <section className="card ws-card" aria-labelledby="report-section-title">
              <div className="section-card-head">
                <FileText size={20} aria-hidden="true" />
                <h2 id="report-section-title">Rekapitulasi Laporan Platform</h2>
              </div>

              <div className="kpi-strip" style={{ marginTop: '0.5rem', marginBottom: '1.25rem' }}>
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
                  <span className="kpi-label">Log Aktivitas</span>
                  <strong className="kpi-value">{notifications.length}</strong>
                  <span className="kpi-meta">Pencatatan sistem</span>
                </div>
              </div>
            </section>

            {/* Maintenance & Server Health */}
            <div className="profile-grid">
              <section className="card ws-card" aria-labelledby="maintenance-title">
                <div className="section-card-head">
                  <Server size={20} aria-hidden="true" />
                  <h2 id="maintenance-title">Pemeliharaan Sistem (Maintenance)</h2>
                </div>

                <div className="settings-list">
                  <div className="setting-row">
                    <div>
                      <strong>Konektivitas Database Supabase</strong>
                      <p className="muted-xs">Uji latensi dan respons kueri tabel master.</p>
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
                      <p className="muted-xs">Hapus data cache browser yang tidak esensial.</p>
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
                      placeholder="Contoh: Pemeliharaan server dijadwalkan pukul 00.00 WIB…"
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
        </main>
      </div>
    </div>
  );
}
