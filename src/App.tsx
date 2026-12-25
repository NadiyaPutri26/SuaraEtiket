import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  fetchMasterData,
  fetchPharmacistProfile,
  getCurrentSession,
  isSupabaseConfigured,
  signOutPharmacist,
  supabase,
} from './lib/supabase';
import { clearNonEssentialUiStorage } from './lib/clientStorage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { ApotekerPage } from './pages/ApotekerPage';
import { PasienPage } from './pages/PasienPage';
import { CookieBanner } from './components/CookieBanner';
import type { AturanPakai, Faskes, Obat, PharmacistProfile } from './types';

type ParsedRoute =
  | { view: 'home' }
  | { view: 'login'; mode: 'login' | 'register' }
  | { view: 'apoteker' }
  | { view: 'pasien'; token: string };

function parseHashRoute(rawHash: string): ParsedRoute {
  const cleaned = rawHash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = cleaned.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;

  if (path === '/login') {
    const params = new URLSearchParams(queryPart);
    const mode = params.get('mode') === 'register' ? 'register' : 'login';
    return { view: 'login', mode };
  }

  if (path === '/apoteker') {
    return { view: 'apoteker' };
  }

  if (path === '/e') {
    return { view: 'pasien', token: '' };
  }

  if (path.startsWith('/e/')) {
    const token = decodeURIComponent(path.slice(3)).split('/')[0].trim();
    return { view: 'pasien', token };
  }

  return { view: 'home' };
}

export function App() {
  const [route, setRoute] = useState<ParsedRoute>(() => parseHashRoute(window.location.hash));
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<PharmacistProfile | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(!isSupabaseConfigured);

  const [faskesList, setFaskesList] = useState<Faskes[]>([]);
  const [obatList, setObatList] = useState<Obat[]>([]);
  const [aturanList, setAturanList] = useState<AturanPakai[]>([]);
  const [dataReady, setDataReady] = useState<boolean>(false);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const refreshMasterData = useCallback(async (includeInactive: boolean) => {
    const res = await fetchMasterData(includeInactive);
    setFaskesList(res.faskes);
    setObatList(res.obat);
    setAturanList(res.aturan);
  }, []);

  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured || !supabase) {
      setAuthReady(true);
      setDataReady(true);
      return () => {
        active = false;
      };
    }

    getCurrentSession()
      .then(async (current) => {
        if (!active) return;
        setSession(current);
        if (current?.user.id) {
          const prof = await fetchPharmacistProfile(current.user.id);
          if (active) setProfile(prof);
        }
        await refreshMasterData(Boolean(current));
      })
      .finally(() => {
        if (active) {
          setAuthReady(true);
          setDataReady(true);
        }
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (nextSession?.user.id) {
        fetchPharmacistProfile(nextSession.user.id).then((prof) => {
          if (active) setProfile(prof);
        });
        refreshMasterData(true);
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshMasterData]);

  const navigateHash = useCallback((target: string) => {
    if (window.location.hash !== target) {
      window.location.hash = target;
    } else {
      setRoute(parseHashRoute(target));
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (route.view === 'apoteker' && !session) {
      navigateHash('#/login');
    }
  }, [authReady, session, route.view, navigateHash]);

  async function handleSignOut() {
    clearNonEssentialUiStorage();
    await signOutPharmacist();
    setSession(null);
    setProfile(null);
    await refreshMasterData(false);
    navigateHash('#/');
  }

  function handleLoginSuccess() {
    navigateHash('#/apoteker');
  }

  const isAuthenticated = Boolean(session);
  const displayName =
    profile?.nama_apoteker ||
    (session?.user.user_metadata?.nama_apoteker as string | undefined) ||
    (session?.user.user_metadata?.full_name as string | undefined) ||
    session?.user.email ||
    '';

  if (!dataReady || !authReady) {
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
      ) : route.view === 'apoteker' && session ? (
        <ApotekerPage
          faskesList={faskesList}
          obatList={obatList}
          aturanList={aturanList}
          userId={session.user.id}
          displayName={displayName}
          userEmail={session.user.email ?? ''}
          onRefreshMasterData={() => refreshMasterData(true)}
          onSignOut={handleSignOut}
        />
      ) : route.view === 'login' ? (
        <LoginPage
          key={route.mode}
          initialMode={route.mode}
          onLoginSuccess={handleLoginSuccess}
        />
      ) : (
        <LandingPage
          isAuthenticated={isAuthenticated}
          obatList={obatList.filter((o) => o.aktif)}
          onGoToAuth={(mode = 'login') =>
            navigateHash(mode === 'register' ? '#/login?mode=register' : '#/login')
          }
          onGoToDashboard={() => navigateHash('#/apoteker')}
        />
      )}

      {(route.view === 'login' || route.view === 'apoteker') && (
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

export default App;
