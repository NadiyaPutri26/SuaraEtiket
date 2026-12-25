export type AudioPlayState = 'idle' | 'obat' | 'aturan' | 'done' | 'error';

export type AudioClipStage = 'obat' | 'aturan';

export interface ChainedAudioController {
  stop: () => void;
  playSingle: (
    src: string,
    callbacks: {
      onEnd: () => void;
      onError: (failedSrc: string) => void;
    }
  ) => void;
  playSequence: (
    obatSrc: string,
    aturanSrc: string,
    callbacks: {
      onStage: (stage: AudioPlayState) => void;
      onError: (failedSrc: string, failedStage: AudioClipStage) => void;
    }
  ) => void;
}

/**
 * Mengecek apakah URL audio benar-benar mengembalikan file audio (bukan HTML 404 SPA fallback).
 * Berguna untuk memberi tahu apoteker sebelum menekan tombol Putar.
 */
export async function checkAudioAvailable(src: string): Promise<boolean> {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:audio/')) return true;

  // Untuk URL lintas-origin (misalnya Supabase Storage), biarkan elemen <audio> memvalidasi
  // jika server membatasi HEAD lewat CORS.
  const isLocal = trimmed.startsWith('/');
  if (!isLocal) {
    try {
      const res = await fetch(trimmed, { method: 'HEAD' });
      const type = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok) return false;
      if (type.includes('text/html')) return false;
      return true;
    } catch {
      return true;
    }
  }

  try {
    const res = await fetch(trimmed, { method: 'HEAD' });
    const type = (res.headers.get('content-type') || '').toLowerCase();
    return res.ok && !type.includes('text/html');
  } catch {
    return false;
  }
}

/**
 * Pengendali audio MP3 statis berurutan tanpa autoplay.
 * Memakai ulang satu elemen HTMLAudioElement agar transisi obat -> aturan tetap
 * diizinkan kebijakan autoplay browser mobile (iOS Safari / Chrome Android).
 */
export function createChainedAudioController(): ChainedAudioController {
  let sharedAudio: HTMLAudioElement | null = null;
  let runId = 0;

  const ensureAudio = () => {
    if (!sharedAudio) {
      sharedAudio = new Audio();
      sharedAudio.preload = 'auto';
    }
    return sharedAudio;
  };

  const stop = () => {
    runId += 1;
    if (sharedAudio) {
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      sharedAudio.pause();
      try {
        sharedAudio.currentTime = 0;
      } catch {
        // Abaikan jika metadata audio belum dimuat
      }
    }
  };

  const playSingle: ChainedAudioController['playSingle'] = (src, callbacks) => {
    stop();
    const myRunId = runId;
    const audio = ensureAudio();

    const fail = () => {
      if (runId !== myRunId) return;
      stop();
      callbacks.onError(src);
    };

    audio.onended = () => {
      if (runId !== myRunId) return;
      callbacks.onEnd();
    };
    audio.onerror = fail;
    audio.src = src;

    audio.play().catch(fail);
  };

  const playSequence: ChainedAudioController['playSequence'] = (
    obatSrc,
    aturanSrc,
    callbacks
  ) => {
    stop();
    const myRunId = runId;
    const audio = ensureAudio();

    const fail = (failedSrc: string, failedStage: AudioClipStage) => {
      if (runId !== myRunId) return;
      stop();
      callbacks.onStage('error');
      callbacks.onError(failedSrc, failedStage);
    };

    const playAturan = () => {
      if (runId !== myRunId) return;
      callbacks.onStage('aturan');
      audio.onended = () => {
        if (runId !== myRunId) return;
        callbacks.onStage('done');
      };
      audio.onerror = () => fail(aturanSrc, 'aturan');
      audio.src = aturanSrc;
      audio.play().catch(() => fail(aturanSrc, 'aturan'));
    };

    callbacks.onStage('obat');
    audio.onended = playAturan;
    audio.onerror = () => fail(obatSrc, 'obat');
    audio.src = obatSrc;
    audio.play().catch(() => fail(obatSrc, 'obat'));
  };

  return { stop, playSingle, playSequence };
}

/**
 * Fallback suara perangkat/browser (Web Speech API, gratis tanpa kuota).
 * Dipakai hanya saat file MP3 belum tersedia atau kuota pembuatan MP3 otomatis habis.
 */
export function isBrowserVoiceSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export function stopBrowserVoice(): void {
  if (!isBrowserVoiceSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Abaikan error pembatalan browser
  }
}

export interface BrowserVoiceCallbacks {
  onStart?: (info: { voiceName: string; usedFallbackLocale: boolean }) => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export function speakWithBrowserVoice(
  text: string,
  bahasa: 'id' | 'jv' | 'su' | 'mad',
  callbacks?: BrowserVoiceCallbacks
): boolean {
  if (!isBrowserVoiceSupported()) {
    callbacks?.onError?.('Browser perangkat ini belum mendukung pembacaan suara otomatis.');
    return false;
  }

  const clean = text.trim();
  if (!clean) {
    callbacks?.onError?.('Naskah aturan pakai masih kosong.');
    return false;
  }

  stopBrowserVoice();

  const utterance = new SpeechSynthesisUtterance(clean);
  const preferredLang =
    bahasa === 'jv' ? 'jv-ID' : bahasa === 'su' ? 'su-ID' : 'id-ID';
  const voices = window.speechSynthesis.getVoices();

  const exactMatch = voices.find((v) =>
    v.lang.toLowerCase().startsWith(preferredLang.slice(0, 2))
  );
  const idMatch = voices.find((v) => v.lang.toLowerCase().startsWith('id'));

  let usedFallbackLocale = false;
  if (exactMatch) {
    utterance.voice = exactMatch;
    utterance.lang = exactMatch.lang;
  } else if (idMatch) {
    utterance.voice = idMatch;
    utterance.lang = idMatch.lang;
    usedFallbackLocale = bahasa !== 'id';
  } else {
    utterance.lang = 'id-ID';
    usedFallbackLocale = bahasa !== 'id';
  }

  utterance.rate = 0.9;
  utterance.pitch = 1;

  utterance.onstart = () => {
    callbacks?.onStart?.({
      voiceName: utterance.voice?.name || 'Suara Perangkat',
      usedFallbackLocale,
    });
  };
  utterance.onend = () => {
    callbacks?.onEnd?.();
  };
  utterance.onerror = () => {
    callbacks?.onError?.('Gagal memutar suara browser pada perangkat ini.');
  };

  try {
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    callbacks?.onError?.('Gagal memulai pemutaran suara browser.');
    return false;
  }
}
