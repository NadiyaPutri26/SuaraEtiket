import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  LayoutDashboard,
  QrCode,
  Pill,
  FileAudio,
  UserRound,
  Users,
  Settings,
  MessageCircle,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Square,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import {
  createVerifiedEtiket,
  fetchEtiketList,
  updateEtiketAktif,
} from '../lib/supabase';
import { fetchPasienList } from '../lib/pasienService';
import {
  checkAudioAvailable,
  createChainedAudioController,
  isBrowserVoiceSupported,
  speakWithBrowserVoice,
  stopBrowserVoice,
} from '../lib/audioPlayer';
import { readSidebarCollapsed, writeSidebarCollapsed } from '../lib/clientStorage';
import {
  BAHASA_AKTIF,
  BAHASA_LABEL,
  getAturanText,
  getItemAudioUrl,
  hasUploadedAudio,
  parseWaktuList,
  type AppSettings,
  type AturanPakai,
  type BahasaKode,
  type Etiket,
  type Faskes,
  type NotifikasiItem,
  type NotifikasiKategori,
  type Obat,
  type Pasien,
  type PharmacistProfile,
} from '../types';
import { CloudIcon, MoonIcon, SunIcon, WaktuMakanBadge } from '../components/MedicalIcons';
import { LabelSticker } from '../components/LabelSticker';
import { StickerPrintActions } from '../components/StickerPrintActions';
import { CatalogManager } from '../components/CatalogManager';
import { NotificationCenter } from '../components/NotificationCenter';
import { BerandaPage } from './BerandaPage';
import { DataPasienPage } from './DataPasienPage';
import { ProfilPage } from './ProfilPage';
import { PengaturanPage } from './PengaturanPage';
import { KontakPage } from './KontakPage';

export type WorkspaceView =
  | 'beranda'
  | 'data_pasien'
  | 'etiket'
  | 'obat'
  | 'aturan'
  | 'profil'
  | 'pengaturan'
  | 'kontak';

interface ApotekerPageProps {
  activeView: WorkspaceView;
  onNavigateView: (view: WorkspaceView) => void;
  faskesList: Faskes[];
  obatList: Obat[];
  aturanList: AturanPakai[];
  userId: string;
  userEmail: string;
  profile: PharmacistProfile | null;
  namaApoteker: string;
  namaInstansi: string;
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onProfileSaved: (updated: PharmacistProfile) => void;
  notifications: NotifikasiItem[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onClearAllNotifications: () => void;
  onNotify: (input: {
    kategori: NotifikasiKategori;
    judul: string;
    pesan: string;
    tone: 'success' | 'error' | 'info';
  }) => void;
  onRefreshMasterData: () => Promise<void>;
  onSignOut: () => void;
  onGlobalSignOut: () => Promise<void>;
}

const VIEW_META: Record<WorkspaceView, { title: string; subtitle: string }> = {
  beranda: {
    title: 'Beranda',
    subtitle: 'Ringkasan QR yang sudah dibuat, grafik kemajuan data, dan daftar monitoring.',
  },
  data_pasien: {
    title: 'Data Pasien & Rekam Medis',
    subtitle: 'Simpan identitas pasien, NIK, No. RM, riwayat alergi, serta kelola obat dan aturan pakai khusus per pasien.',
  },
  etiket: {
    title: 'Verifikasi & Cetak Etiket QR',
    subtitle: 'Pilih pasien (opsional), obat, aturan pakai, dan bahasa, dengarkan audio aturan pakai, lalu cetak stiker 50×30 mm via Bluetooth atau PNG.',
  },
  obat: {
    title: 'Obat',
    subtitle: 'Tambahkan, perbarui, dan atur status ketersediaan daftar obat Anda.',
  },
  aturan: {
    title: 'Aturan Pakai',
    subtitle: 'Kelola aturan minum obat beserta naskah dan audio dalam empat bahasa.',
  },
  profil: {
    title: 'Profil Apoteker & Apotek',
    subtitle: 'Kelola identitas apoteker dan nama apotek/instansi yang tampil di ruang kerja.',
  },
  pengaturan: {
    title: 'Pengaturan',
    subtitle: 'Atur bahasa bawaan, ukuran teks, notifikasi, keamanan akun, dan privasi.',
  },
  kontak: {
    title: 'Kontak Tim Pengembang',
    subtitle: 'Laporkan kendala teknis atau sampaikan saran pengembangan aplikasi.',
  },
};

function BrandDot() {
  return (
    <svg className="brand-logo-svg" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="17" fill="#0f3d1e" />
      <path
        d="M11 22c0-6 4.5-10.5 11.5-11 0.3 6.5-4 11.5-10.5 12-0.4 0-1-0.2-1-1Z"
        fill="#a8d85e"
      />
      <path
        d="M12.5 23.5c3.2-2.6 6.2-5.6 8.8-9.2"
        stroke="#0f3d1e"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="24.5" cy="11.5" r="3" fill="#e67e0f" />
    </svg>
  );
}

export function ApotekerPage({
  activeView,
  onNavigateView,
  faskesList,
  obatList,
  aturanList,
  userId,
  userEmail,
  profile,
  namaApoteker,
  namaInstansi,
  settings,
  onSaveSettings,
  onProfileSaved,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClearAllNotifications,
  onNotify,
  onRefreshMasterData,
  onSignOut,
  onGlobalSignOut,
}: ApotekerPageProps) {
  const activeObatList = useMemo(() => obatList.filter((o) => o.aktif), [obatList]);
  const activeAturanList = useMemo(
    () => aturanList.filter((a) => a.aktif !== false),
    [aturanList]
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => readSidebarCollapsed());
  const [obatId, setObatId] = useState<string>(activeObatList[0]?.id ?? '');
  const [aturanId, setAturanId] = useState<string>(activeAturanList[0]?.id ?? '');
  const [bahasa, setBahasa] = useState<BahasaKode>(settings.defaultBahasa);

  const [aturanAudioPlayed, setAturanAudioPlayed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playingSource, setPlayingSource] = useState<'mp3' | 'browser' | null>(null);
  const [playedViaBrowser, setPlayedViaBrowser] = useState(false);
  const [browserVoiceNote, setBrowserVoiceNote] = useState('');
  const [audioError, setAudioError] = useState('');
  const [aturanClipStatus, setAturanClipStatus] = useState<'checking' | 'ready' | 'missing'>(
    'checking'
  );
  const [verifiedChecked, setVerifiedChecked] = useState(false);

  const [selectedPasienId, setSelectedPasienId] = useState<string>('');
  const [pasienList, setPasienList] = useState<Pasien[]>([]);
  const [pasienLoading, setPasienLoading] = useState(true);
  const [pasienError, setPasienError] = useState('');
  const [pasienSource, setPasienSource] = useState<'supabase' | 'local'>('supabase');

  const [etikets, setEtikets] = useState<Etiket[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeEtiket, setActiveEtiket] = useState<Etiket | null>(null);

  const audioCtrlRef = useRef(createChainedAudioController());

  useEffect(() => {
    setBahasa(settings.defaultBahasa);
  }, [settings.defaultBahasa]);

  useEffect(() => {
    if (activeObatList.length > 0 && !activeObatList.some((o) => o.id === obatId)) {
      setObatId(activeObatList[0].id);
    }
  }, [activeObatList, obatId]);

  useEffect(() => {
    if (activeAturanList.length > 0 && !activeAturanList.some((a) => a.id === aturanId)) {
      setAturanId(activeAturanList[0].id);
    }
  }, [activeAturanList, aturanId]);

  const selectedObat = useMemo(
    () => activeObatList.find((o) => o.id === obatId) ?? activeObatList[0],
    [activeObatList, obatId]
  );
  const selectedAturan = useMemo(
    () => activeAturanList.find((a) => a.id === aturanId) ?? activeAturanList[0],
    [activeAturanList, aturanId]
  );
  const selectedPasien = useMemo(
    () => (selectedPasienId ? pasienList.find((p) => p.id === selectedPasienId) ?? null : null),
    [pasienList, selectedPasienId]
  );

  const internalFaskesId = useMemo(() => {
    const key = namaInstansi.trim().toLowerCase().replace(/\s+/g, ' ');
    if (key) {
      const matched = faskesList.find(
        (f) => f.nama.trim().toLowerCase().replace(/\s+/g, ' ') === key
      );
      if (matched) return matched.id;
    }
    return faskesList[0]?.id ?? 'FSK-01';
  }, [faskesList, namaInstansi]);

  const stopAudio = useCallback(() => {
    audioCtrlRef.current.stop();
    stopBrowserVoice();
    setIsPlaying(false);
    setPlayingSource(null);
  }, []);

  function resetVerificationGate() {
    stopAudio();
    setAturanAudioPlayed(false);
    setPlayedViaBrowser(false);
    setBrowserVoiceNote('');
    setVerifiedChecked(false);
    setAudioError('');
  }

  function handleToggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeSidebarCollapsed(next);
      return next;
    });
  }

  useEffect(() => {
    const ctrl = audioCtrlRef.current;
    return () => {
      ctrl.stop();
      stopBrowserVoice();
    };
  }, []);

  useEffect(() => {
    if (!selectedAturan) return;
    let cancelled = false;
    const aturanSrc = getItemAudioUrl(selectedAturan, bahasa);
    setAturanClipStatus('checking');

    checkAudioAvailable(aturanSrc).then((ok) => {
      if (!cancelled) setAturanClipStatus(ok ? 'ready' : 'missing');
    });

    return () => {
      cancelled = true;
    };
  }, [selectedAturan, bahasa]);

  const refreshEtikets = useCallback(async () => {
    setListLoading(true);
    setListError('');
    try {
      const items = await fetchEtiketList();
      setEtikets(items);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal memuat daftar etiket.');
    } finally {
      setListLoading(false);
    }
  }, []);

  const refreshPasien = useCallback(async () => {
    setPasienLoading(true);
    setPasienError('');
    try {
      const res = await fetchPasienList(namaInstansi);
      setPasienList(res.items);
      setPasienSource(res.source);
      if (res.error) setPasienError(res.error);
    } catch (err) {
      setPasienError(err instanceof Error ? err.message : 'Gagal memuat data pasien.');
    } finally {
      setPasienLoading(false);
    }
  }, [namaInstansi]);

  useEffect(() => {
    refreshEtikets();
  }, [refreshEtikets]);

  useEffect(() => {
    refreshPasien();
  }, [refreshPasien]);

  function handleNavigate(view: WorkspaceView) {
    stopAudio();
    setDrawerOpen(false);
    onNavigateView(view);
  }

  function handlePlayBrowserVoice() {
    if (!selectedAturan) return;
    stopAudio();
    setAudioError('');
    setBrowserVoiceNote('');
    const text = getAturanText(selectedAturan, bahasa);
    const started = speakWithBrowserVoice(text, bahasa, {
      onStart: ({ usedFallbackLocale }) => {
        setIsPlaying(true);
        setPlayingSource('browser');
        setBrowserVoiceNote(
          usedFallbackLocale
            ? 'Memutar dengan suara perangkat (bahasa Indonesia).'
            : 'Memutar dengan suara perangkat.'
        );
      },
      onEnd: () => {
        setIsPlaying(false);
        setPlayingSource(null);
        setAturanAudioPlayed(true);
        setPlayedViaBrowser(true);
      },
      onError: (msg) => {
        setIsPlaying(false);
        setPlayingSource(null);
        setBrowserVoiceNote('');
        setAudioError(msg);
      },
    });
    if (!started) {
      setIsPlaying(false);
      setPlayingSource(null);
    }
  }

  function handlePlayAturanAudio() {
    if (!selectedAturan) return;
    stopBrowserVoice();
    setAudioError('');
    setBrowserVoiceNote('');
    const src = getItemAudioUrl(selectedAturan, bahasa);
    setIsPlaying(true);
    setPlayingSource('mp3');

    audioCtrlRef.current.playSingle(src, {
      onEnd: () => {
        setIsPlaying(false);
        setPlayingSource(null);
        setAturanAudioPlayed(true);
        setPlayedViaBrowser(false);
      },
      onError: () => {
        setIsPlaying(false);
        setPlayingSource(null);
        setAturanClipStatus('missing');
        if (isBrowserVoiceSupported()) {
          setAudioError(
            `File MP3 ${BAHASA_LABEL[bahasa]} (${selectedAturan.id}) belum tersedia. Anda bisa memakai tombol Suara Browser di atas atau membuat/mengunggah MP3 di menu Aturan Pakai.`
          );
        } else {
          setAudioError(
            `Audio aturan pakai ${BAHASA_LABEL[bahasa]} (${selectedAturan.id}) belum tersedia. Buka menu Aturan Pakai untuk membuat atau mengunggah file .mp3.`
          );
        }
      },
    });
  }

  async function handleCatalogChanged(kind?: 'obat' | 'aturan', focusId?: string) {
    await onRefreshMasterData();
    if (kind === 'obat' && focusId) setObatId(focusId);
    if (kind === 'aturan' && focusId) setAturanId(focusId);
    resetVerificationGate();
  }

  const canVerify = aturanAudioPlayed;
  const canSave = canVerify && verifiedChecked && !saving;

  async function handleSaveAndGenerate() {
    if (!canSave || !selectedObat || !selectedAturan) return;
    setSaving(true);
    try {
      const created = await createVerifiedEtiket({
        faskes_id: internalFaskesId,
        obat_id: selectedObat.id,
        aturan_id: selectedAturan.id,
        bahasa,
        dibuat_oleh: userId,
        pasien_id: selectedPasien?.id || null,
        nama_panggilan_publik: selectedPasien?.nama_panggilan.trim() || null,
      });
      setActiveEtiket(created);
      onNotify({
        kategori: 'etiket',
        judul: 'Etiket QR berhasil dibuat',
        pesan: `${selectedPasien ? `${selectedPasien.nama_lengkap} · ` : ''}${selectedObat.nama} ${selectedObat.dosis} · ${selectedAturan.frekuensi} (${BAHASA_LABEL[bahasa]})`,
        tone: 'success',
      });
      await refreshEtikets();
    } catch (err) {
      onNotify({
        kategori: 'etiket',
        judul: 'Gagal membuat etiket QR',
        pesan: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan etiket.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleAktif(item: Etiket) {
    setListError('');
    try {
      const nextAktif = !item.aktif;
      await updateEtiketAktif(item.token, nextAktif, userId);
      if (activeEtiket?.token === item.token) {
        setActiveEtiket((prev) => (prev ? { ...prev, aktif: nextAktif } : null));
      }
      await refreshEtikets();
      onNotify({
        kategori: 'etiket',
        judul: nextAktif ? 'Etiket diaktifkan' : 'Etiket dinonaktifkan',
        pesan: `Kode #${item.token.slice(0, 8)} kini berstatus ${nextAktif ? 'Aktif' : 'Nonaktif'}.`,
        tone: 'info',
      });
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Gagal memperbarui status etiket.');
      onNotify({
        kategori: 'etiket',
        judul: 'Gagal memperbarui etiket',
        pesan: err instanceof Error ? err.message : 'Perubahan status tidak berhasil.',
        tone: 'error',
      });
    }
  }

  const qrUrl = activeEtiket
    ? `${window.location.origin}/#/e/${encodeURIComponent(activeEtiket.token)}`
    : '';
  const activeObatRef = activeEtiket
    ? obatList.find((o) => o.id === activeEtiket.obat_id) ?? selectedObat
    : selectedObat;
  const activeAturanRef = activeEtiket
    ? aturanList.find((a) => a.id === activeEtiket.aturan_id) ?? selectedAturan
    : selectedAturan;

  const meta = VIEW_META[activeView];

  const mainNavItems: Array<{ id: WorkspaceView; label: string; icon: typeof QrCode; count?: number }> = [
    { id: 'data_pasien', label: 'Data Pasien', icon: Users, count: pasienList.length },
    { id: 'etiket', label: 'Terbitkan QR', icon: QrCode },
    { id: 'obat', label: 'Tambah Obat', icon: Pill, count: obatList.length },
    { id: 'aturan', label: 'Aturan Pakai', icon: FileAudio, count: aturanList.length },
  ];

  const accountNavItems: Array<{ id: WorkspaceView; label: string; icon: typeof UserRound }> = [
    { id: 'profil', label: 'Profil', icon: UserRound },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
    { id: 'kontak', label: 'Kontak Tim', icon: MessageCircle },
  ];

  const browserVoiceReady = isBrowserVoiceSupported();

  return (
    <div className={`ws-shell ${sidebarCollapsed ? 'is-collapsed' : ''}`}>
      {drawerOpen && (
        <div
          className="ws-drawer-backdrop no-print"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside
        className={`ws-sidebar no-print ${drawerOpen ? 'is-open' : ''}`}
        aria-label="Navigasi ruang kerja apoteker"
      >
        <div className="ws-sidebar-head">
          <button
            type="button"
            className="brand-link ws-brand-btn"
            onClick={() => handleNavigate('beranda')}
            title="Beranda"
          >
            <BrandDot />
            <span className="brand-wordmark">SuaraEtiket</span>
          </button>
          <button
            type="button"
            className="ws-collapse-btn"
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            onClick={handleToggleSidebarCollapse}
          >
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button
            type="button"
            className="ws-drawer-close"
            aria-label="Tutup menu"
            onClick={() => setDrawerOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="ws-nav-group" aria-label="Ringkasan">
          <button
            type="button"
            className={`ws-nav-item ${activeView === 'beranda' ? 'is-active' : ''}`}
            aria-current={activeView === 'beranda' ? 'page' : undefined}
            aria-label="Beranda"
            title={sidebarCollapsed ? 'Beranda' : undefined}
            onClick={() => handleNavigate('beranda')}
          >
            <LayoutDashboard size={18} aria-hidden="true" />
            <span className="ws-nav-text">Beranda</span>
          </button>
        </nav>

        <nav className="ws-nav-group" aria-label="Menu utama">
          <span className="ws-nav-label">Layanan</span>
          {mainNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`ws-nav-item ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => handleNavigate(item.id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="ws-nav-text">{item.label}</span>
                {typeof item.count === 'number' && (
                  <span className="ws-nav-count">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <nav className="ws-nav-group" aria-label="Menu akun">
          <span className="ws-nav-label">Akun</span>
          {accountNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`ws-nav-item ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => handleNavigate(item.id)}
              >
                <Icon size={18} aria-hidden="true" />
                <span className="ws-nav-text">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="ws-sidebar-foot">
          <button
            type="button"
            className="ws-nav-item is-logout"
            aria-label="Keluar"
            title={sidebarCollapsed ? 'Keluar' : undefined}
            onClick={onSignOut}
          >
            <LogOut size={18} aria-hidden="true" />
            <span className="ws-nav-text">Keluar</span>
          </button>
        </div>
      </aside>

      <div className="ws-main">
        <header className="ws-header no-print">
          <div className="ws-header-left">
            <button
              type="button"
              className="ws-menu-toggle"
              aria-label="Buka menu navigasi"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="ws-identity">
              <strong className="ws-pharmacy-name">{namaInstansi || 'Apotek Anda'}</strong>
              <span className="ws-pharmacist-name">{namaApoteker || userEmail}</span>
            </div>
          </div>

          <div className="ws-header-right">
            <NotificationCenter
              items={notifications}
              onMarkRead={onMarkNotificationRead}
              onMarkAllRead={onMarkAllNotificationsRead}
              onClearAll={onClearAllNotifications}
            />
            <button
              type="button"
              className="btn btn-outline btn-xs ws-header-logout"
              onClick={onSignOut}
            >
              <LogOut size={14} aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className="ws-content" id="konten-utama">
          <div className="ws-page-head no-print">
            <h1>{meta.title}</h1>
            <p className="muted-sm">{meta.subtitle}</p>
          </div>

          {activeView === 'beranda' ? (
            <BerandaPage
              etikets={etikets}
              etiketsLoading={listLoading}
              etiketsError={listError}
              obatList={obatList}
              aturanList={aturanList}
              notifications={notifications}
              showTicketCodeOnSticker={settings.showTicketCodeOnSticker}
              onRefreshEtikets={refreshEtikets}
              onToggleEtiketAktif={handleToggleAktif}
              onNavigateView={handleNavigate}
            />
          ) : activeView === 'data_pasien' ? (
            <DataPasienPage
              pasienList={pasienList}
              pasienLoading={pasienLoading}
              pasienError={pasienError}
              pasienSource={pasienSource}
              etikets={etikets}
              obatList={obatList}
              aturanList={aturanList}
              faskesId={internalFaskesId}
              userId={userId}
              namaInstansi={namaInstansi}
              defaultBahasa={settings.defaultBahasa}
              showTicketCodeOnSticker={settings.showTicketCodeOnSticker}
              onRefreshPasien={refreshPasien}
              onRefreshEtikets={refreshEtikets}
              onToggleEtiketAktif={handleToggleAktif}
              onNotify={onNotify}
            />
          ) : activeView === 'obat' || activeView === 'aturan' ? (
            <CatalogManager
              mode={activeView}
              onSwitchMode={(nextMode) => handleNavigate(nextMode)}
              obatList={obatList}
              aturanList={aturanList}
              onCatalogChanged={handleCatalogChanged}
              onNotify={onNotify}
            />
          ) : activeView === 'profil' ? (
            <ProfilPage
              userId={userId}
              userEmail={userEmail}
              profile={profile}
              fallbackNamaApoteker={namaApoteker}
              onProfileSaved={onProfileSaved}
              onNotify={onNotify}
            />
          ) : activeView === 'pengaturan' ? (
            <PengaturanPage
              settings={settings}
              onSaveSettings={onSaveSettings}
              onGlobalSignOut={onGlobalSignOut}
              onNotify={onNotify}
            />
          ) : activeView === 'kontak' ? (
            <KontakPage
              defaultName={namaApoteker}
              defaultInstansi={namaInstansi}
              defaultEmail={userEmail}
              onNotify={onNotify}
            />
          ) : !selectedObat || !selectedAturan ? (
            <section className="card ws-card" role="status">
              <h2>Daftar masih kosong</h2>
              <p className="muted-sm" style={{ marginTop: '0.4rem' }}>
                Tambahkan minimal satu obat dan satu aturan pakai terlebih dahulu sebelum mencetak
                stiker QR.
              </p>
              <div className="save-actions" style={{ marginTop: '1rem' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleNavigate('obat')}
                >
                  Tambah Obat
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => handleNavigate('aturan')}
                >
                  Tambah Aturan Pakai
                </button>
              </div>
            </section>
          ) : (
            <>
              <div className="apoteker-grid">
                <section className="card ws-card no-print" aria-labelledby="section-pilih-title">
                  <h2 id="section-pilih-title">1. Pilih Pasien, Obat, Aturan Pakai &amp; Bahasa</h2>

                  {pasienList.length > 0 && (
                    <div className="field" style={{ marginBottom: '0.85rem' }}>
                      <label htmlFor="sel-pasien">Tautkan ke Pasien (Opsional)</label>
                      <select
                        id="sel-pasien"
                        value={selectedPasienId}
                        onChange={(e) => setSelectedPasienId(e.target.value)}
                      >
                        <option value="">Tanpa profil pasien (umum)</option>
                        {pasienList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.no_rm} — {p.nama_lengkap}
                            {p.nama_panggilan ? ` (QR: ${p.nama_panggilan})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedPasien && selectedPasien.riwayat_alergi.trim() && (
                    <div className="patient-allergy-banner" role="alert" style={{ marginBottom: '0.85rem' }}>
                      <AlertTriangle size={16} aria-hidden="true" />
                      <div>
                        <strong>Perhatian Alergi ({selectedPasien.nama_lengkap}):</strong>{' '}
                        {selectedPasien.riwayat_alergi}
                      </div>
                    </div>
                  )}

                  <div className="form-grid-3">
                    <div className="field">
                      <label htmlFor="sel-obat">Obat</label>
                      <select
                        id="sel-obat"
                        value={obatId}
                        onChange={(e) => {
                          setObatId(e.target.value);
                          resetVerificationGate();
                        }}
                      >
                        {activeObatList.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.id} — {o.nama} {o.dosis}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="sel-aturan">Aturan Pakai</label>
                      <select
                        id="sel-aturan"
                        value={aturanId}
                        onChange={(e) => {
                          setAturanId(e.target.value);
                          resetVerificationGate();
                        }}
                      >
                        {activeAturanList.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.id} — {a.frekuensi} ({a.waktu_makan} makan)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="sel-bahasa">Bahasa Audio</label>
                      <select
                        id="sel-bahasa"
                        value={bahasa}
                        onChange={(e) => {
                          setBahasa(e.target.value as BahasaKode);
                          resetVerificationGate();
                        }}
                      >
                        {BAHASA_AKTIF.map((b) => (
                          <option key={b.kode} value={b.kode}>
                            {b.ringkas}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="preview-box">
                    <div className="preview-head">
                      <strong>
                        {selectedObat.nama} {selectedObat.dosis} ({selectedObat.bentuk})
                      </strong>
                      <WaktuMakanBadge waktu={selectedAturan.waktu_makan} />
                    </div>

                    <div className="time-icons-row" aria-label="Jadwal waktu minum">
                      {(() => {
                        const waktuAktif = parseWaktuList(selectedAturan);
                        return (
                          <>
                            <div
                              className={`time-slot ${waktuAktif.includes('pagi') ? 'is-on is-pagi' : ''}`}
                            >
                              <SunIcon className="icon-md" />
                              <span>Pagi</span>
                            </div>
                            <div
                              className={`time-slot ${waktuAktif.includes('siang') ? 'is-on is-siang' : ''}`}
                            >
                              <CloudIcon className="icon-md" />
                              <span>Siang</span>
                            </div>
                            <div
                              className={`time-slot ${waktuAktif.includes('malam') ? 'is-on is-malam' : ''}`}
                            >
                              <MoonIcon className="icon-md" />
                              <span>Malam</span>
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <div className="script-preview">
                      <span className="script-label">Naskah {BAHASA_LABEL[bahasa]}</span>
                      <p className="script-regional">{getAturanText(selectedAturan, bahasa)}</p>
                      {bahasa !== 'id' && (
                        <>
                          <span className="script-label">Arti Bahasa Indonesia</span>
                          <p className="script-id">{selectedAturan.teks_id}</p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="verify-audio-panel">
                    <h3>2. Verifikasi Audio Aturan Pakai</h3>

                    <div
                      className={`audio-step ${
                        aturanAudioPlayed
                          ? 'is-done'
                          : aturanClipStatus === 'missing'
                            ? 'is-missing'
                            : ''
                      }`}
                    >
                      <div className="audio-single-row">
                        <div>
                          <strong>
                            Audio Aturan {selectedAturan.id} · {BAHASA_LABEL[bahasa]}
                          </strong>
                          <span className="muted-xs">
                            {hasUploadedAudio(selectedAturan)
                              ? 'Menggunakan audio unggahan'
                              : `File bawaan · ${bahasa}/${selectedAturan.id}.mp3`}
                          </span>
                          <span
                            className={`clip-availability ${
                              aturanAudioPlayed || aturanClipStatus === 'ready'
                                ? 'is-ok'
                                : aturanClipStatus === 'missing'
                                  ? 'is-missing'
                                  : ''
                            }`}
                          >
                            {aturanAudioPlayed
                              ? playedViaBrowser
                                ? 'Sudah didengarkan (suara perangkat)'
                                : 'Sudah didengarkan'
                              : aturanClipStatus === 'checking'
                                ? 'Memeriksa ketersediaan audio…'
                                : aturanClipStatus === 'ready'
                                  ? 'Audio MP3 siap diputar'
                                  : browserVoiceReady
                                    ? 'MP3 belum tersedia — suara perangkat siap dipakai'
                                    : 'Audio belum tersedia untuk bahasa ini'}
                          </span>
                        </div>

                        <div className="audio-toolbar">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={
                              isPlaying && playingSource === 'mp3'
                                ? stopAudio
                                : handlePlayAturanAudio
                            }
                            aria-live="polite"
                          >
                            {isPlaying && playingSource === 'mp3' ? (
                              <>
                                <Square size={14} aria-hidden="true" />
                                <span>Berhenti</span>
                              </>
                            ) : (
                              <>
                                <Play size={14} aria-hidden="true" />
                                <span>
                                  {aturanAudioPlayed && !playedViaBrowser
                                    ? 'Putar Ulang MP3'
                                    : 'Putar Audio Aturan'}
                                </span>
                              </>
                            )}
                          </button>

                          {browserVoiceReady && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={
                                isPlaying && playingSource === 'browser'
                                  ? stopAudio
                                  : handlePlayBrowserVoice
                              }
                            >
                              {isPlaying && playingSource === 'browser' ? (
                                <>
                                  <Square size={14} aria-hidden="true" />
                                  <span>Berhenti</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 size={14} aria-hidden="true" />
                                  <span>Suara Browser</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {browserVoiceNote && (
                      <div className="alert-status" role="status">
                        {browserVoiceNote}
                      </div>
                    )}

                    {audioError && (
                      <div className="alert-danger" role="alert">
                        {audioError}
                      </div>
                    )}

                    <label className={`verify-checkbox ${!canVerify ? 'is-locked' : ''}`}>
                      <input
                        type="checkbox"
                        checked={verifiedChecked}
                        disabled={!canVerify}
                        onChange={(e) => setVerifiedChecked(e.target.checked)}
                      />
                      <span>
                        Sudah saya periksa — obat, dosis, dan audio aturan pakai{' '}
                        {BAHASA_LABEL[bahasa]} sesuai resep.
                      </span>
                    </label>

                    <div className="save-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={!canSave}
                        onClick={handleSaveAndGenerate}
                      >
                        {saving ? 'Menyimpan…' : 'Simpan & Generate QR'}
                      </button>
                      <span className="muted-xs" aria-live="polite">
                        {!canVerify
                          ? 'Dengarkan audio aturan pakai terlebih dahulu.'
                          : !verifiedChecked
                            ? 'Centang verifikasi untuk membuka tombol simpan.'
                            : 'Siap menerbitkan stiker QR.'}
                      </span>
                    </div>
                  </div>
                </section>

                <section className="card ws-card print-panel" aria-labelledby="section-qr-title">
                  <h2 id="section-qr-title" className="no-print">
                    3. Stiker Thermal 50×30 mm
                  </h2>

                  {activeEtiket && activeObatRef && activeAturanRef ? (
                    <>
                      <div className="print-target">
                        <LabelSticker
                          url={qrUrl}
                          obat={activeObatRef}
                          aturan={activeAturanRef}
                          bahasa={activeEtiket.bahasa}
                          token={activeEtiket.token}
                          showTicketCode={settings.showTicketCodeOnSticker}
                          namaPanggilan={activeEtiket.nama_panggilan_publik}
                        />
                      </div>

                      <div className="qr-url-box no-print">
                        <span className="muted-xs">Tautan QR (token acak tanpa NIK/rekam medis):</span>
                        <code className="mono">{qrUrl}</code>
                      </div>

                      <StickerPrintActions
                        sticker={{
                          url: qrUrl,
                          obat: activeObatRef,
                          aturan: activeAturanRef,
                          bahasa: activeEtiket.bahasa,
                          token: activeEtiket.token,
                          showTicketCode: settings.showTicketCodeOnSticker,
                          namaPanggilan: activeEtiket.nama_panggilan_publik,
                        }}
                        patientHref={`#/e/${activeEtiket.token}`}
                        onStatus={(tone, title, message) =>
                          onNotify({ kategori: 'etiket', judul: title, pesan: message || '', tone })
                        }
                      />
                    </>
                  ) : (
                    <div className="empty-sticker no-print">
                      <p>
                        Belum ada QR yang dipilih. Dengarkan audio aturan pakai, centang verifikasi,
                        lalu tekan <strong>Simpan &amp; Generate QR</strong>.
                      </p>
                    </div>
                  )}

                  <p className="field-hint no-print">
                    Format cetak <strong>50×30 mm</strong> siap dipakai pada printer thermal.
                  </p>
                </section>
              </div>

              <section className="card ws-card section-gap no-print" aria-labelledby="section-list-title">
                <div className="panel-title-row">
                  <div>
                    <h2 id="section-list-title">Etiket QR Tersimpan ({etikets.length})</h2>
                    <p className="muted-sm">
                      Hanya nama panggilan (opsional) yang tampil di halaman QR. NIK, No. RM, dan
                      rekam medis tetap privat di menu Data Pasien.
                    </p>
                  </div>
                  <button type="button" className="btn btn-outline btn-xs" onClick={refreshEtikets}>
                    <RefreshCw size={13} aria-hidden="true" />
                    <span>Muat Ulang</span>
                  </button>
                </div>

                {listLoading ? (
                  <p className="muted-sm" style={{ marginTop: '0.75rem' }}>
                    Memuat daftar etiket…
                  </p>
                ) : listError ? (
                  <div className="alert-danger" role="alert" style={{ marginTop: '0.75rem' }}>
                    {listError}
                  </div>
                ) : etikets.length === 0 ? (
                  <p className="muted-sm" style={{ marginTop: '0.75rem' }}>
                    Belum ada etiket QR yang diterbitkan.
                  </p>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Token</th>
                          <th>Obat</th>
                          <th>Aturan</th>
                          <th>Bahasa</th>
                          <th>Status</th>
                          <th className="text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {etikets.map((item) => {
                          const o = obatList.find((x) => x.id === item.obat_id);
                          const a = aturanList.find((x) => x.id === item.aturan_id);
                          return (
                            <tr key={item.token}>
                              <td className="mono">{item.token.slice(0, 10)}…</td>
                              <td>
                                <strong>{o ? `${o.nama} ${o.dosis}` : item.obat_id}</strong>
                                {item.nama_panggilan_publik && (
                                  <div className="muted-xs">
                                    Untuk: {item.nama_panggilan_publik}
                                  </div>
                                )}
                              </td>
                              <td>{a ? `${a.id} · ${a.frekuensi}` : item.aturan_id}</td>
                              <td>{BAHASA_LABEL[item.bahasa]}</td>
                              <td>
                                <span className={item.aktif ? 'status-ok' : 'status-off'}>
                                  {item.aktif ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </td>
                              <td className="text-right row-actions">
                                <button
                                  type="button"
                                  className="btn-link-inline"
                                  onClick={() => setActiveEtiket(item)}
                                >
                                  Lihat QR
                                </button>
                                {item.aktif && (
                                  <a className="btn-link-inline" href={`#/e/${item.token}`}>
                                    Pasien
                                  </a>
                                )}
                                <button
                                  type="button"
                                  className={`btn-link-inline ${item.aktif ? 'btn-link-danger' : ''}`}
                                  onClick={() => handleToggleAktif(item)}
                                >
                                  {item.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
