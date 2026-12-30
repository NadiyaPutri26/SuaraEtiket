import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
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
import { Camera, Upload, X } from 'lucide-react';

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
  const [namaPanggilan, setNamaPanggilan] = useState<string>('');

  const [playState, setPlayState] = useState<AudioPlayState>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [shareMsg, setShareMsg] = useState('');

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const audioCtrlRef = useRef(createChainedAudioController());

  useEffect(() => {
    const ctrl = audioCtrlRef.current;
    return () => {
      ctrl.stop();
      stopBrowserVoice();
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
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
          setNamaPanggilan('');
          setStatusMsg(INVALID_TOKEN_MSG);
          return;
        }
        setObat(res.obat);
        setAturan(res.aturan);
        setBahasa(res.bahasa);
        setNamaPanggilan(String(res.nama_panggilan_publik ?? '').trim());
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

  async function startCameraScan() {
    setScanError('');
    setScanning(true);
    setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode('qr-reader-container');
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 250, height: 250 } },
          (decodedText) => {
            scanner.stop().catch(() => {});
            setScanning(false);
            const match = decodedText.match(/\/e\/([a-fA-F0-9]+)/);
            const scannedToken = match ? match[1] : decodedText.trim();
            if (onSubmitToken) {
              onSubmitToken(scannedToken);
            } else {
              window.location.hash = `#/e/${encodeURIComponent(scannedToken)}`;
            }
          },
          () => {}
        );
      } catch {
        setScanning(false);
        setScanError(
          'Gagal mengakses kamera perangkat (sering terjadi di laptop jika izin browser belum diizinkan atau perangkat tidak memiliki webcam). Silakan gunakan tombol "Unggah Foto QR" untuk mengunggah gambar/screenshot kode QR Anda.'
        );
      }
    }, 150);
  }

  async function stopCameraScan() {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
      } catch {
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }

  async function handleFileUploadScan(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError('');
    const scanner = new Html5Qrcode('qr-reader-container');
    try {
      const decodedText = await scanner.scanFile(file, true);
      const match = decodedText.match(/\/e\/([a-fA-F0-9]+)/);
      const scannedToken = match ? match[1] : decodedText.trim();
      if (onSubmitToken) {
        onSubmitToken(scannedToken);
      } else {
        window.location.hash = `#/e/${encodeURIComponent(scannedToken)}`;
      }
    } catch {
      setScanError('QR code tidak terdeteksi pada gambar yang diunggah. Coba foto ulang dengan pencahayaan yang jelas.');
    }
  }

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

          {scanning ? (
            <div className="stack-md" style={{ marginTop: '0.75rem' }}>
              <div id="qr-reader-container" style={{ width: '100%', borderRadius: '12px', overflow: 'hidden' }} />
              <button type="button" className="btn btn-outline btn-block" onClick={stopCameraScan}>
                <X size={16} />
                <span>Tutup Kamera</span>
              </button>
            </div>
          ) : (
            <div className="patient-secondary-actions" style={{ marginTop: '0.75rem' }}>
              <button type="button" className="btn btn-primary" onClick={startCameraScan}>
                <Camera size={18} aria-hidden="true" />
                <span>Scan QR Kamera</span>
              </button>
              <label className="btn btn-outline" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                <Upload size={18} aria-hidden="true" />
                <span>Unggah Foto QR</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  style={{ display: 'none' }}
                  onChange={handleFileUploadScan}
                />
              </label>
            </div>
          )}

          {scanError && (
            <div className="alert-danger" role="alert" style={{ marginTop: '0.75rem' }}>
              {scanError}
            </div>
          )}

          <form className="stack-md" onSubmit={handleLookupSubmit} style={{ marginTop: '1rem' }}>
            <div className="field">
              <label htmlFor="patient-token-input">Atau Masukkan Kode Token Etiket</label>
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
          <a href="#/" className="btn btn-outline btn-block" style={{ marginTop: '0.5rem' }}>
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
          {namaPanggilan && (
            <p className="patient-greeting">Petunjuk obat untuk {namaPanggilan}</p>
          )}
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
