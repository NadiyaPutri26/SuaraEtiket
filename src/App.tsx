import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  clearAllNotifikasi,
  createNotifikasi,
  fetchMasterData,
  fetchNotifikasi,
  fetchPharmacistProfile,
  getCurrentSession,
  isSupabaseConfigured,
  markAllNotifikasiRead,
  markNotifikasiRead,
  signOutPharmacist,
  supabase,
} from './lib/supabase';
import {
  applyTextSizePreference,
  clearNonEssentialUiStorage,
  readAppSettings,
  writeAppSettings,
  recordLoginSession,
} from './lib/clientStorage';
import { ToastProvider, useToast } from './components/ToastProvider';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ApotekerPage, type WorkspaceView } from './pages/ApotekerPage';
import { ProfilPage } from './pages/ProfilPage';
import { PasienPage } from './pages/PasienPage';
import { AdminPage } from './pages/AdminPage';
import { CookieBanner } from './components/CookieBanner';
import type {
  AppSettings,
  AturanPakai,
  Faskes,
  NotifikasiItem,
  NotifikasiKategori,
  Obat,
  PharmacistProfile,
} from './types';

type ParsedRoute =
  | { view: 'home' }
  | { view: 'login'; mode: 'login' | 'register' }
  | { view: 'workspace'; section: WorkspaceView }
  | { view: 'pasien'; token: string };

const LAST_ACTIVE_KEY = 'suaraetiket_last_active';
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

function parseHashRoute(rawHash: string): ParsedRoute {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
  if (pathname.startsWith('/e/')) {
    const token = decodeURIComponent(pathname.slice(3)).split('/')[0].trim();
    if (token) return { view: 'pasien', token };
  }

  const cleaned = rawHash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = cleaned.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;

  if (path === '/login') {
    const params = new URLSearchParams(queryPart);
    const mode = params.get('mode') === 'register' ? 'register' : 'login';
    return { view: 'login', mode };
  }

  if (path === '/beranda') return { view: 'workspace', section: 'beranda' };
  if (path === '/data-pasien' || path === '/pasien') {
    return { view: 'workspace', section: 'data_pasien' };
  }
  if (path === '/apoteker') return { view: 'workspace', section: 'etiket' };
  if (path === '/katalog' || path === '/katalog/obat') {
    return { view: 'workspace', section: 'obat' };
  }
  if (path === '/katalog/aturan') return { view: 'workspace', section: 'aturan' };
  if (path === '/profil') return { view: 'workspace', section: 'profil' };
  if (path === '/pengaturan') return { view: 'workspace', section: 'pengaturan' };
  if (path === '/kontak') return { view: 'workspace', section: 'kontak' };

  if (path === '/e') return { view: 'pasien', token: '' };
  if (path.startsWith('/e/')) {
    const token = decodeURIComponent(path.slice(3)).split('/')[0].trim();
    return { view: 'pasien', token };
  }

  return { view: 'home' };
}

function sectionToHash(section: WorkspaceView): string {
  switch (section) {
    case 'beranda':
      return '#/beranda';
    case 'data_pasien':
      return '#/data-pasien';
    case 'obat':
      return '#/katalog/obat';
    case 'aturan':
      return '#/katalog/aturan';
    case 'profil':
      return '#/profil';
    case 'pengaturan':
      return '#/pengaturan';
    case 'kontak':
      return '#/kontak';
    default:
      return '#/apoteker';
  }
}

function AppContent({
  settings,
  onSaveSettings,
}: {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
}) {
  const { showToast } = useToast();

  const [route, setRoute] = useState<ParsedRoute>(() => parseHashRoute(window.location.hash));
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<PharmacistProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [authReady, setAuthReady] = useState<boolean>(!isSupabaseConfigured);

  const [faskesList, setFaskesList] = useState<Faskes[]>([]);
  const [obatList, setObatList] = useState<Obat[]>([]);
  const [aturanList, setAturanList] = useState<AturanPakai[]>([]);
  const [notifications, setNotifications] = useState<NotifikasiItem[]>([]);
  const [dataReady, setDataReady] = useState<boolean>(false);
  const loadedUserIdRef = useRef<string | null>(null);

  const handleSignOut = useCallback(async () => {
    loadedUserIdRef.current = null;
    clearNonEssentialUiStorage();
    try {
      sessionStorage.removeItem('suaraetiket_draft_kontak');
      sessionStorage.removeItem('suaraetiket_draft_register');
      if (typeof sessionStorage !== 'undefined') {
        Object.keys(sessionStorage)
          .filter(
            (k) =>
              k.startsWith('suaraetiket_draft_profil_') ||
              k.startsWith('suaraetiket_draft_pasien_')
          )
          .forEach((k) => sessionStorage.removeItem(k));
      }
    } catch {
    }
    await signOutPharmacist('local');
    setSession(null);
    setProfile(null);
    setNotifications([]);
    await refreshMasterData(false);
    navigateHash('#/');
  }, []);

  const navigateHash = useCallback((target: string) => {
    if (window.location.hash !== target) {
      window.location.hash = target;
    } else {
      setRoute(parseHashRoute(target));
    }
  }, []);

  const refreshMasterData = useCallback(async (includeInactive: boolean) => {
    const res = await fetchMasterData(includeInactive);
    setFaskesList(res.faskes);
    setObatList(res.obat);
    setAturanList(res.aturan);
  }, []);

  useEffect(() => {
    const updateActiveTime = () => {
      try {
        localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
      } catch {
      }
    };

    updateActiveTime();
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    for (const ev of events) {
      window.addEventListener(ev, updateActiveTime, { passive: true });
    }

    const hasSession = Boolean(session?.user.id);
    const interval = setInterval(() => {
      if (!hasSession) return;
      try {
        const lastRaw = localStorage.getItem(LAST_ACTIVE_KEY);
        const last = lastRaw ? Number(lastRaw) : Date.now();
        if (Date.now() - last > TWELVE_HOURS_MS) {
          handleSignOut();
          showToast({
            tone: 'info',
            title: 'Sesi berakhir',
            message: 'Sesi login berakhir otomatis karena tidak aktif selama 12 jam.',
          });
        }
      } catch {
      }
    }, 60000);

    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, updateActiveTime);
      }
      clearInterval(interval);
    };
  }, [session?.user.id, handleSignOut, showToast]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const loadAccountContext = useCallback(async (userId: string) => {
    const [prof, notifs] = await Promise.all([
      fetchPharmacistProfile(userId),
      fetchNotifikasi(userId),
    ]);
    setProfile(prof);
    setNotifications(notifs);
    setProfileLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured || !supabase) {
      setAuthReady(true);
      setDataReady(true);
      setProfileLoaded(true);
      return () => {
        active = false;
      };
    }

    getCurrentSession()
      .then(async (current) => {
        if (!active) return;
        const currentUid = current?.user.id ?? null;
        loadedUserIdRef.current = currentUid;
        setSession(current);
        if (current?.user.email) {
          recordLoginSession(current.user.email);
        }
        if (currentUid) {
          await loadAccountContext(currentUid);
        } else {
          setProfileLoaded(true);
        }
        await refreshMasterData(Boolean(currentUid));
      })
      .finally(() => {
        if (active) {
          setAuthReady(true);
          setDataReady(true);
        }
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      const nextUid = nextSession?.user.id ?? null;

      if (event === 'TOKEN_REFRESHED' || (nextUid && nextUid === loadedUserIdRef.current)) {
        setSession((prev) => {
          if (
            prev &&
            nextSession &&
            prev.access_token === nextSession.access_token &&
            prev.user.id === nextSession.user.id
          ) {
            return prev;
          }
          return nextSession;
        });
        return;
      }

      if (event === 'INITIAL_SESSION' && nextUid === loadedUserIdRef.current) {
        return;
      }

      if (nextUid) {
        loadedUserIdRef.current = nextUid;
        setSession(nextSession);
        if (nextSession?.user.email) {
          recordLoginSession(nextSession.user.email);
        }
        setProfileLoaded(false);
        loadAccountContext(nextUid);
        refreshMasterData(true);
      } else {
        loadedUserIdRef.current = null;
        setSession(null);
        setProfile(null);
        setNotifications([]);
        setProfileLoaded(true);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshMasterData, loadAccountContext]);

  useEffect(() => {
    if (!authReady) return;
    if (route.view === 'workspace' && !session) {
      navigateHash('#/login');
    }
  }, [authReady, session, route.view, navigateHash]);

  const handleNotify = useCallback(
    (input: {
      kategori: NotifikasiKategori;
      judul: string;
      pesan: string;
      tone: 'success' | 'error' | 'info';
    }) => {
      showToast({ tone: input.tone, title: input.judul, message: input.pesan });
      if (session?.user.id && input.tone !== 'error') {
        createNotifikasi({
          user_id: session.user.id,
          judul: input.judul,
          pesan: input.pesan,
          kategori: input.kategori,
        }).then((saved) => {
          if (saved) {
            setNotifications((prev) => [saved, ...prev].slice(0, 40));
          }
        });
      }
    },
    [session?.user.id, showToast]
  );

  async function handleMarkRead(id: string) {
    if (!session?.user.id) return;
    setNotifications((prev) => prev.map((item) => (item.id === id ? { ...item, dibaca: true } : item)));
    await markNotifikasiRead(id, session.user.id);
  }

  async function handleMarkAllRead() {
    if (!session?.user.id) return;
    setNotifications((prev) => prev.map((item) => ({ ...item, dibaca: true })));
    await markAllNotifikasiRead(session.user.id);
  }

  async function handleClearAllNotifications() {
    if (!session?.user.id) return;
    setNotifications([]);
    await clearAllNotifikasi(session.user.id);
    showToast({ tone: 'info', title: 'Riwayat notifikasi dibersihkan' });
  }

  async function handleGlobalSignOut() {
    loadedUserIdRef.current = null;
    clearNonEssentialUiStorage();
    try {
      sessionStorage.removeItem('suaraetiket_draft_kontak');
      sessionStorage.removeItem('suaraetiket_draft_register');
      Object.keys(sessionStorage)
        .filter(
          (k) =>
            k.startsWith('suaraetiket_draft_profil_') ||
            k.startsWith('suaraetiket_draft_pasien_')
        )
        .forEach((k) => sessionStorage.removeItem(k));
    } catch {
    }
    setSession(null);
    setProfile(null);
    setNotifications([]);
    await refreshMasterData(false);
    navigateHash('#/');
    showToast({ tone: 'info', title: 'Berhasil keluar dari semua perangkat' });
  }

  const isAuthenticated = Boolean(session);
  const metaNamaApoteker =
    (session?.user.user_metadata?.nama_apoteker as string | undefined) ||
    (session?.user.user_metadata?.full_name as string | undefined) ||
    '';
  const metaNamaInstansi =
    (session?.user.user_metadata?.nama_instansi as string | undefined) || '';
  const metaNomorSipa =
    (session?.user.user_metadata?.nomor_sipa as string | undefined) || '';
  const metaTeleponInstansi =
    (session?.user.user_metadata?.telepon_instansi as string | undefined) || '';
  const metaAlamatInstansi =
    (session?.user.user_metadata?.alamat_instansi as string | undefined) || '';

  const namaApoteker = profile?.nama_apoteker || metaNamaApoteker || session?.user.email || '';
  const namaInstansi = (profile?.nama_instansi || metaNamaInstansi || '').trim();
  const nomorSipa = (profile?.nomor_sipa || metaNomorSipa || '').trim();
  const teleponInstansi = (profile?.telepon_instansi || metaTeleponInstansi || '').trim();
  const alamatInstansi = (profile?.alamat_instansi || metaAlamatInstansi || '').trim();
  const normalizedEmail = (session?.user.email ?? '').trim().toLowerCase();
  const isAdminUser = Boolean(
    normalizedEmail === 'admin@suaraetiket.id' || profile?.peran === 'admin'
  );
  const needsOnboarding = Boolean(
    session &&
      profileLoaded &&
      !isAdminUser &&
      (!namaInstansi || !nomorSipa || !teleponInstansi || !alamatInstansi)
  );

  if (!dataReady || !authReady || (session && !profileLoaded)) {
    return (
      <main className="loading-screen" id="konten-utama" role="status" aria-live="polite">
        <p>Memuat SuaraEtiket…</p>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <a className="skip-link no-print" href="#konten-utama">
        Langsung ke konten utama
      </a>

      {route.view === 'pasien' ? (
        <PasienPage
          token={route.token}
          onSubmitToken={(tok) => navigateHash(`#/e/${encodeURIComponent(tok)}`)}
        />
      ) : session ? (
        isAdminUser ? (
          <AdminPage
            userEmail={session.user.email ?? 'admin@suaraetiket.id'}
            faskesList={faskesList}
            obatList={obatList}
            aturanList={aturanList}
            notifications={notifications}
            onRefreshMasterData={() => refreshMasterData(true)}
            onSignOut={handleSignOut}
            onNotify={handleNotify}
          />
        ) : needsOnboarding ? (
          <ProfilPage
            userId={session.user.id}
            userEmail={session.user.email ?? ''}
            profile={profile}
            fallbackNamaApoteker={metaNamaApoteker}
            fallbackNamaInstansi={metaNamaInstansi}
            fallbackNomorSipa={metaNomorSipa}
            fallbackTeleponInstansi={metaTeleponInstansi}
            fallbackAlamatInstansi={metaAlamatInstansi}
            onboardingMode
            onProfileSaved={(updated) => {
              setProfile(updated);
              refreshMasterData(true);
            }}
            onNotify={handleNotify}
            onSignOut={handleSignOut}
          />
        ) : (
          <ApotekerPage
            activeView={route.view === 'workspace' ? route.section : 'beranda'}
            onNavigateView={(section) => navigateHash(sectionToHash(section))}
            faskesList={faskesList}
            obatList={obatList}
            aturanList={aturanList}
            userId={session.user.id}
            userEmail={session.user.email ?? ''}
            profile={profile}
            namaApoteker={namaApoteker}
            namaInstansi={namaInstansi}
            settings={settings}
            onSaveSettings={onSaveSettings}
            onProfileSaved={(updated) => {
              setProfile(updated);
              refreshMasterData(true);
            }}
            notifications={notifications}
            onMarkNotificationRead={handleMarkRead}
            onMarkAllNotificationsRead={handleMarkAllRead}
            onClearAllNotifications={handleClearAllNotifications}
            onNotify={handleNotify}
            onRefreshMasterData={() => refreshMasterData(true)}
            onSignOut={handleSignOut}
            onGlobalSignOut={handleGlobalSignOut}
          />
        )
      ) : route.view === 'login' ? (
        <LoginPage
          key={route.mode}
          initialMode={route.mode}
          onLoginSuccess={() => navigateHash('#/beranda')}
        />
      ) : (
        <LandingPage
          isAuthenticated={isAuthenticated}
          obatList={obatList.filter((o) => o.aktif)}
          onGoToAuth={(mode = 'login') =>
            navigateHash(mode === 'register' ? '#/login?mode=register' : '#/login')
          }
          onGoToDashboard={() => navigateHash('#/beranda')}
        />
      )}

      {route.view === 'login' && (
        <footer className="app-footer no-print">
          <div className="container footer-inner">
            <p>
              <strong>Isi aturan pakai wajib diverifikasi apoteker.</strong> Tidak menyimpan nama
              lengkap, NIK, atau data pribadi pasien pada tabel publik maupun URL kode QR.
            </p>
            <p className="muted-xs">
              Melengkapi etiket aksesibel dan bukan pengganti etiket Braille.
            </p>
          </div>
        </footer>
      )}

      <CookieBanner />
    </div>
  );
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => readAppSettings());

  useEffect(() => {
    applyTextSizePreference(settings.textSize);
  }, [settings.textSize]);

  const handleSaveSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    writeAppSettings(next);
  }, []);

  return (
    <ToastProvider enabled={settings.toastsEnabled}>
      <AppContent settings={settings} onSaveSettings={handleSaveSettings} />
    </ToastProvider>
  );
}

export default App;
