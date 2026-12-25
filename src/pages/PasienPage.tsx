import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fetchEtiketByToken } from '../lib/supabase';
import {
  createChainedAudioController,
  isBrowserVoiceSupported,
  speakWithBrowserVoice,
  stopBrowserVoice,
  type AudioPlayState,
} from '../lib/audioPlayer';
import {
  BAHASA_LABEL,
  getAturanText,
  getItemAudioUrl,
  parseWaktuList,
  type AturanPakai,
  type BahasaKode,
  type Obat,
} from '../types';
import { CloudIcon, MoonIcon, SunIcon, WaktuMakanBadge } from '../components/MedicalIcons';

interface PasienPageProps {
  token: string;
  onSubmitToken?: (token: string) => void;
}

const FALLBACK_AUDIO_MSG =
  'Audio aturan pakai belum tersedia atau gagal dimuat. Baca teks aturan pakai di bawah atau tanyakan ke apoteker.';
const INVALID_TOKEN_MSG =
  'Etiket tidak ditemukan atau sudah dinonaktifkan. Silakan tanyakan ke apoteker.';

export function PasienPage({ token, onSubmitToken }: PasienPageProps) {
  const [tokenInput, setTokenInput] = useState(token);
  const [loading, setLoading] = useState(Boolean(token));
  const [invalidToken, setInvalidToken] = useState(false);
  const [obat, setObat] = useState<Obat | null>(null);
  const [aturan, setAturan] = useState<AturanPakai | null>(null);
  const [bahasa, setBahasa] = useState<BahasaKode>('jv');

  const [playState, setPlayState] = useState<AudioPlayState>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [shareMsg, setShareMsg] = useState('');

  const audioCtrlRef = useRef(createChainedAudioController());

  useEffect(() => {
    const ctrl = audioCtrlRef.current;
    return () => {
      ctrl.stop();
      stopBrowserVoice();
    };
  }, []);

  useEffect(() => {
    audioCtrlRef.current.stop();
    stopBrowserVoice();
    setPlayState('idle');
    setStatusMsg('');
    setInvalidToken(false);
    setTokenInput(token);

    if (!token.trim()) {
      setLoading(false);
      setObat(null);
      setAturan(null);
      return;
    }

    setLoading(true);
    let cancelled = false;
    fetchEtiketByToken(token)
      .then((res) => {
        if (cancelled) return;
        if (!res || !res.aktif || !res.verified_by_pharmacist || !res.obat || !res.aturan) {
          setInvalidToken(true);
          setObat(null);
          setAturan(null);
          setStatusMsg(INVALID_TOKEN_MSG);
          return;
        }
        setObat(res.obat);
        setAturan(res.aturan);
        setBahasa(res.bahasa);
      })
      .catch(() => {
        if (cancelled) return;
        setInvalidToken(true);
        setStatusMsg(INVALID_TOKEN_MSG);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  function handleLookupSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    if (onSubmitToken) {
      onSubmitToken(cleaned);
    } else {
      window.location.hash = `#/e/${encodeURIComponent(cleaned)}`;
    }
  }

  // TANPA autoplay: coba MP3 aturan pakai; jika gagal/tidak ada, otomatis pakai suara browser
  function handlePlay() {
    if (!aturan || invalidToken) return;
    setStatusMsg('');
    stopBrowserVoice();

    const aturanSrc = getItemAudioUrl(aturan, bahasa);
    const regionalText = getAturanText(aturan, bahasa);
    setPlayState('aturan');
    setStatusMsg(`Memutar aturan pakai (${BAHASA_LABEL[bahasa]})…`);

    audioCtrlRef.current.playSingle(aturanSrc, {
      onEnd: () => {
        setPlayState('done');
        setStatusMsg('Selesai diputar. Tekan Ulangi bila ingin mendengarkan kembali.');
      },
      onError: () => {
        if (isBrowserVoiceSupported() && regionalText) {
          speakWithBrowserVoice(regionalText, bahasa, {
            onStart: ({ usedFallbackLocale }) => {
              setPlayState('aturan');
              setStatusMsg(
                usedFallbackLocale
                  ? 'Memutar dengan suara perangkat (memakai logat Indonesia terdekat)…'
                  : 'Memutar dengan suara perangkat…'
              );
            },
            onEnd: () => {
              setPlayState('done');
              setStatusMsg('Selesai dibacakan oleh suara perangkat.');
            },
            onError: () => {
              setPlayState('error');
              setStatusMsg(FALLBACK_AUDIO_MSG);
            },
          });
          return;
        }
        setPlayState('error');
        setStatusMsg(FALLBACK_AUDIO_MSG);
      },
    });
  }

  function handleStop() {
    audioCtrlRef.current.stop();
    stopBrowserVoice();
    setPlayState('idle');
    setStatusMsg('Pemutaran dihentikan.');
  }

  async function handleShare() {
    const url = window.location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        setShareMsg('Tautan petunjuk obat berhasil disalin untuk dibagikan ke keluarga.');
        return;
      }
      throw new Error('Clipboard tidak tersedia');
    } catch {
      setShareMsg(`Salin tautan ini: ${url}`);
    }
  }

  if (!token.trim()) {
    return (
      <main className="patient-page" id="konten-utama">
        <div className="patient-card">
          <span className="patient-brand">SuaraEtiket</span>
          <h1>Buka Petunjuk Obat</h1>
          <p className="muted-sm">
            Pindai kode QR pada stiker obat Anda dengan kamera ponsel, atau masukkan kode token
            etiket yang tertera di bawah QR.
          </p>
          <form className="stack-md" onSubmit={handleLookupSubmit}>
            <div className="field">
              <label htmlFor="patient-token-input">Kode Token Etiket</label>
              <input
                id="patient-token-input"
                className="mono"
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Tempel kode token QR di sini"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Buka Etiket
            </button>
          </form>
          <a href="#/" className="btn btn-outline btn-block">
            Kembali ke Beranda
          </a>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="patient-page" id="konten-utama">
        <div className="patient-card" role="status" aria-live="polite">
          <p className="muted-sm">Memuat petunjuk obat…</p>
        </div>
      </main>
    );
  }

  if (invalidToken || !obat || !aturan) {
    return (
      <main className="patient-page" id="konten-utama">
        <div className="patient-card">
          <span className="patient-brand">SuaraEtiket</span>
          <h1>Petunjuk Obat</h1>
          <div className="alert-danger patient-alert" role="alert">
            {statusMsg || INVALID_TOKEN_MSG}
          </div>
          <a href="#/e" className="btn btn-outline btn-block">
            Masukkan Kode Lain
          </a>
          <a href="#/" className="btn btn-outline btn-block">
            Kembali ke Beranda
          </a>
        </div>
      </main>
    );
  }

  const waktuAktif = parseWaktuList(aturan);
  const regionalText = getAturanText(aturan, bahasa);
  const isPlaying = playState === 'aturan';

  return (
    <main className="patient-page" id="konten-utama">
      <article className="patient-card" aria-labelledby="patient-drug-heading">
        <header className="patient-head">
          <span className="patient-brand">SuaraEtiket · {BAHASA_LABEL[bahasa]}</span>
          <span className="patient-proto">Terverifikasi apoteker</span>
        </header>

        <div className="patient-drug-block">
          <h1 id="patient-drug-heading">
            {obat.nama} {obat.dosis}
          </h1>
          <p className="patient-freq">
            {aturan.frekuensi} · {obat.bentuk}
          </p>
          <WaktuMakanBadge waktu={aturan.waktu_makan} />
        </div>

        <div className="time-icons-row" aria-label="Jadwal waktu minum obat">
          <div className={`time-slot ${waktuAktif.includes('pagi') ? 'is-on is-pagi' : ''}`}>
            <SunIcon className="icon-lg" />
            <span>Pagi</span>
          </div>
          <div className={`time-slot ${waktuAktif.includes('siang') ? 'is-on is-siang' : ''}`}>
            <CloudIcon className="icon-lg" />
            <span>Siang</span>
          </div>
          <div className={`time-slot ${waktuAktif.includes('malam') ? 'is-on is-malam' : ''}`}>
            <MoonIcon className="icon-lg" />
            <span>Malam</span>
          </div>
        </div>

        <button
          type="button"
          className="btn-giant-play"
          onClick={handlePlay}
          aria-live="polite"
          aria-label={`Putar aturan pakai ${obat.nama} ${obat.dosis} dalam ${BAHASA_LABEL[bahasa]}`}
        >
          <svg
            className="play-btn-icon"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M8 5.14v13.72a1 1 0 0 0 1.53.85l10.8-6.86a1 1 0 0 0 0-1.7L9.53 4.29A1 1 0 0 0 8 5.14Z" />
          </svg>
          <span>{isPlaying ? 'Memutar aturan minum…' : 'Putar'}</span>
        </button>

        <div className="patient-secondary-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={isPlaying ? handleStop : handlePlay}
          >
            {isPlaying ? 'Berhenti' : 'Ulangi'}
          </button>
          <button type="button" className="btn btn-outline" onClick={handleShare}>
            Bagikan ke Keluarga
          </button>
        </div>

        {playState === 'error' ? (
          <div className="alert-danger patient-alert" role="alert">
            <p>{statusMsg || FALLBACK_AUDIO_MSG}</p>
          </div>
        ) : (
          statusMsg && (
            <div className="alert-status" role="status" aria-live="polite">
              {statusMsg}
            </div>
          )
        )}

        {shareMsg && (
          <div className="alert-ok" role="status" aria-live="polite">
            {shareMsg}
          </div>
        )}

        <section className="patient-script" aria-label="Teks aturan pakai obat">
          <span className="script-label">Aturan Pakai ({BAHASA_LABEL[bahasa]})</span>
          <p className="patient-script-main">{regionalText}</p>
          {bahasa !== 'id' && (
            <>
              <span className="script-label">Bahasa Indonesia</span>
              <p className="patient-script-id">{aturan.teks_id}</p>
            </>
          )}
        </section>

        <footer className="patient-foot">
          Melengkapi etiket aksesibel (bukan pengganti etiket Braille). Bila ragu, selalu tanyakan
          ke apoteker.
        </footer>
      </article>
    </main>
  );
}
