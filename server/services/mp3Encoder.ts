import { Mp3Encoder } from '@breezystack/lamejs';

interface ParsedWav {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  pcmData: Buffer;
}

function parseWavBuffer(wav: Buffer): ParsedWav {
  if (wav.length < 44) {
    throw new Error('Data audio WAV dari server suara terlalu pendek.');
  }

  const riff = wav.toString('ascii', 0, 4);
  const wave = wav.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || wave !== 'WAVE') {
    throw new Error('Format audio yang diterima bukan file WAV standar.');
  }

  let offset = 12;
  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let pcmData: Buffer | null = null;

  while (offset + 8 <= wav.length) {
    const chunkId = wav.toString('ascii', offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(dataStart + chunkSize, wav.length);

    if (chunkId === 'fmt ' && chunkSize >= 16 && dataEnd - dataStart >= 16) {
      channels = wav.readUInt16LE(dataStart + 2);
      sampleRate = wav.readUInt32LE(dataStart + 4);
      bitsPerSample = wav.readUInt16LE(dataStart + 14);
    } else if (chunkId === 'data') {
      pcmData = wav.subarray(dataStart, dataEnd);
      break;
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (!pcmData || pcmData.length === 0) {
    throw new Error('Data suara PCM tidak ditemukan di dalam file audio.');
  }

  return { sampleRate, channels, bitsPerSample, pcmData };
}

export function encodeWavToMp3(wavBuffer: Buffer, kbps = 64): { mp3: Buffer; sampleRate: number } {
  const { sampleRate, channels, bitsPerSample, pcmData } = parseWavBuffer(wavBuffer);
  if (bitsPerSample !== 16) {
    throw new Error(`Kedalaman bit audio tidak didukung (${bitsPerSample}-bit).`);
  }

  const bytesPerSample = 2;
  const totalSamples = Math.floor(pcmData.length / bytesPerSample);
  const frameCount = Math.floor(totalSamples / Math.max(1, channels));

  const mono = new Int16Array(frameCount);
  if (channels <= 1) {
    for (let i = 0; i < frameCount; i += 1) {
      mono[i] = pcmData.readInt16LE(i * 2);
    }
  } else {
    for (let i = 0; i < frameCount; i += 1) {
      let sum = 0;
      for (let ch = 0; ch < channels; ch += 1) {
        sum += pcmData.readInt16LE((i * channels + ch) * 2);
      }
      mono[i] = Math.round(sum / channels);
    }
  }

  const encoder = new Mp3Encoder(1, sampleRate, kbps);
  const blockSize = 1152;
  const chunks: Buffer[] = [];

  for (let i = 0; i < mono.length; i += blockSize) {
    const slice = mono.subarray(i, i + blockSize);
    const mp3Chunk = encoder.encodeBuffer(slice);
    if (mp3Chunk.length > 0) {
      chunks.push(Buffer.from(mp3Chunk));
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    chunks.push(Buffer.from(flushed));
  }

  const mp3 = Buffer.concat(chunks);
  if (mp3.length === 0) {
    throw new Error('Gagal mengonversi audio menjadi format MP3.');
  }
  return { mp3, sampleRate };
}
