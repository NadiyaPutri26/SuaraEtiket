export type AudioPlayState = 'idle' | 'obat' | 'aturan' | 'done' | 'error';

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
      onError: (failedSrc: string) => void;
    }
  ) => void;
}

/**
 * Pengendali audio MP3 statis berurutan tanpa autoplay.
 * Menggunakan counter `runId` untuk membatalkan callback audio lama saat pengguna
 * menekan Stop/Ulangi atau mengganti pilihan obat/aturan/bahasa.
 */
export function createChainedAudioController(): ChainedAudioController {
  let currentAudio: HTMLAudioElement | null = null;
  let runId = 0;

  const stop = () => {
    runId += 1;
    if (currentAudio) {
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
  };

  const playSingle: ChainedAudioController['playSingle'] = (src, callbacks) => {
    stop();
    const myRunId = runId;
    const audio = new Audio(src);
    currentAudio = audio;

    const fail = () => {
      if (runId !== myRunId) return;
      stop();
      callbacks.onError(src);
    };

    audio.onerror = fail;
    audio.onended = () => {
      if (runId !== myRunId) return;
      currentAudio = null;
      callbacks.onEnd();
    };

    audio.play().catch(fail);
  };

  const playSequence: ChainedAudioController['playSequence'] = (
    obatSrc,
    aturanSrc,
    callbacks
  ) => {
    stop();
    const myRunId = runId;

    const fail = (failedSrc: string) => {
      if (runId !== myRunId) return;
      stop();
      callbacks.onStage('error');
      callbacks.onError(failedSrc);
    };

    callbacks.onStage('obat');
    const obatAudio = new Audio(obatSrc);
    currentAudio = obatAudio;

    obatAudio.onerror = () => fail(obatSrc);
    obatAudio.onended = () => {
      if (runId !== myRunId) return;
      callbacks.onStage('aturan');
      const aturanAudio = new Audio(aturanSrc);
      currentAudio = aturanAudio;

      aturanAudio.onerror = () => fail(aturanSrc);
      aturanAudio.onended = () => {
        if (runId !== myRunId) return;
        currentAudio = null;
        callbacks.onStage('done');
      };

      aturanAudio.play().catch(() => fail(aturanSrc));
    };

    obatAudio.play().catch(() => fail(obatSrc));
  };

  return { stop, playSingle, playSequence };
}
