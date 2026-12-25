import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import { Mp3Encoder } from '@breezystack/lamejs';
import type { IncomingMessage, ServerResponse } from 'node:http';

type BahasaKode = 'id' | 'jv' | 'su' | 'mad';
type Req = IncomingMessage & { body?: unknown; method?: string; headers: Record<string, string | string[] | undefined> };
type Res = ServerResponse & {
  status?: (code: number) => Res;
  json?: (data: unknown) => void;
};

const LANGUAGE_META: Record<BahasaKode, { name: string; register: string }> = {
  id: { name: 'Bahasa Indonesia', register: 'Bahasa Indonesia baku yang hangat dan jelas' },
  jv: { name: 'Bahasa Jawa', register: 'Krama Alus yang sopan dan mudah dipahami lansia' },
  su: { name: 'Bahasa Sunda', register: 'Sunda Lemes yang halus dan jelas didengarkan' },
  mad: { name: 'Bahasa Madura', register: 'Bahasa Madura sopan dan alami sehari-hari' },
};

function isBahasaKode(value: unknown): value is BahasaKode {
  return value === 'id' || value === 'jv' || value === 'su' || value === 'mad';
}

function sendJson(res: Res, status: number, payload: unknown): void {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const next = res.status(status);
    if (typeof next.json === 'function') {
      next.json(payload);
      return;
    }
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function cleanText(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

async function readBody(req: Req): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function encodeWavToMp3(wavBuffer: Buffer, kbps = 64): { mp3: Buffer; sampleRate: number } {
  if (wavBuffer.length < 44) {
    throw new Error('Data audio WAV dari server suara terlalu pendek.');
  }
  if (wavBuffer.toString('ascii', 0, 4) !== 'RIFF' || wavBuffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Format audio yang diterima bukan file WAV standar.');
  }

  let offset = 12;
  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let pcmData: Buffer | null = null;

  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(dataStart + chunkSize, wavBuffer.length);

    if (chunkId === 'fmt ' && chunkSize >= 16 && dataEnd - dataStart >= 16) {
      channels = wavBuffer.readUInt16LE(dataStart + 2);
      sampleRate = wavBuffer.readUInt32LE(dataStart + 4);
      bitsPerSample = wavBuffer.readUInt16LE(dataStart + 14);
    } else if (chunkId === 'data') {
      pcmData = wavBuffer.subarray(dataStart, dataEnd);
      break;
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (!pcmData || pcmData.length === 0) {
    throw new Error('Data suara PCM tidak ditemukan di dalam file audio.');
  }
  if (bitsPerSample !== 16) {
    throw new Error(`Kedalaman bit audio tidak didukung (${bitsPerSample}-bit).`);
  }

  const totalSamples = Math.floor(pcmData.length / 2);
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
  const chunks: Buffer[] = [];
  for (let i = 0; i < mono.length; i += 1152) {
    const mp3Chunk = encoder.encodeBuffer(mono.subarray(i, i + 1152));
    if (mp3Chunk.length > 0) chunks.push(Buffer.from(mp3Chunk));
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) chunks.push(Buffer.from(flushed));

  const mp3 = Buffer.concat(chunks);
  if (mp3.length === 0) {
    throw new Error('Gagal mengonversi audio menjadi format MP3.');
  }
  return { mp3, sampleRate };
}

export default async function handler(req: Req, res: Res): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Metode tidak didukung. Gunakan POST.' });
    return;
  }

  const geminiKey = String(process.env.GEMINI_API_KEY ?? '').trim();
  if (!geminiKey) {
    sendJson(res, 500, {
      error: 'Kunci GEMINI_API_KEY belum terpasang di server. Tambahkan pada Environment Variables lalu deploy ulang.',
    });
    return;
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const supabaseAnonKey = String(
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
  ).trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    sendJson(res, 503, {
      error: 'Koneksi akun server belum lengkap. Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY tersedia di Environment Variables.',
    });
    return;
  }

  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] ?? '' : String(rawAuth ?? '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    sendJson(res, 401, { error: 'Sesi apoteker tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }

  const verifier = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await verifier.auth.getUser(token);
  if (authError || !authData.user) {
    sendJson(res, 401, { error: 'Sesi apoteker tidak valid atau sudah berakhir. Silakan masuk ulang.' });
    return;
  }

  const body = await readBody(req);
  const bahasa = body.bahasa;
  const text = cleanText(body.text, 420);

  if (!isBahasaKode(bahasa)) {
    sendJson(res, 400, { error: 'Kode bahasa tidak valid (gunakan id, jv, su, atau mad).' });
    return;
  }
  if (!text) {
    sendJson(res, 400, { error: `Teks ${LANGUAGE_META[bahasa].name} wajib diisi sebelum membuat audio.` });
    return;
  }

  const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

  const audioAi = new GoogleGenAI({
    apiKey: geminiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const langInfo = LANGUAGE_META[bahasa];
  let lastErr: unknown = null;

  for (const model of TTS_MODELS) {
    try {
      const interaction = await audioAi.interactions.create({
        model,
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: `Baca dengan pelafalan ${langInfo.name} (${langInfo.register}) yang sangat jelas, hangat, tenang, sedikit pelan, seperti apoteker yang menjelaskan aturan minum obat kepada pasien.`,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ voice: 'Kore' }],
        },
        store: false,
      });

      const audioOut = interaction.output_audio;
      if (!audioOut?.data) {
        lastErr = new Error(`Server suara tidak mengembalikan audio untuk ${langInfo.name}.`);
        continue;
      }

      const wavBuffer = Buffer.from(audioOut.data, 'base64');
      const { mp3, sampleRate } = encodeWavToMp3(wavBuffer, 64);

      sendJson(res, 200, {
        bahasa,
        model,
        mimeType: 'audio/mpeg',
        base64: mp3.toString('base64'),
        sizeBytes: mp3.length,
        sampleRate,
      });
      return;
    } catch (err) {
      lastErr = err;
      const raw = err instanceof Error ? err.message : String(err ?? '');
      const lower = raw.toLowerCase();
      const shouldRetryFallback =
        lower.includes('resource_exhausted') ||
        lower.includes('429') ||
        lower.includes('503') ||
        lower.includes('overloaded');
      if (!shouldRetryFallback) {
        break;
      }
    }
  }

  const raw =
    lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'Terjadi gangguan pada layanan suara.');
  const lower = raw.toLowerCase();
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    sendJson(res, 429, {
      code: 'QUOTA_EXCEEDED',
      fallbackBrowserVoice: true,
      error:
        'Kuota harian pembuatan file MP3 otomatis sedang habis. Anda dapat langsung memakai Suara Browser (gratis) atau mengunggah file .mp3 sendiri.',
    });
    return;
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    sendJson(res, 502, {
      error: 'Kunci GEMINI_API_KEY tidak valid atau izin ditolak. Periksa Environment Variables.',
    });
    return;
  }
  sendJson(res, 500, { error: raw.length > 220 ? `${raw.slice(0, 220)}…` : raw });
}
