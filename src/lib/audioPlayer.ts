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
