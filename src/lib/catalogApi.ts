import { getCurrentSession } from './supabase';
import type { BahasaKode, WaktuMakan } from '../types';

export interface TranslationResult {
  source: string;
  teks_id: string;
  teks_jv: string;
  teks_su: string;
  teks_mad: string;
}

export interface GeneratedAudioResult {
  bahasa: BahasaKode;
  model?: string;
  mimeType: string;
  base64: string;
  sizeBytes: number;
  sampleRate: number;
}

export class CatalogApiError extends Error {
  status: number;
  code?: string;
  fallbackBrowserVoice: boolean;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; fallbackBrowserVoice?: boolean }
  ) {
    super(message);
    this.name = 'CatalogApiError';
    this.status = status;
    this.code = options?.code;
    this.fallbackBrowserVoice = Boolean(options?.fallbackBrowserVoice);
  }
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const session = await getCurrentSession();
  if (!session?.access_token) {
    throw new CatalogApiError('Sesi apoteker tidak aktif. Silakan masuk terlebih dahulu.', 401);
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  };
}

async function parseJsonOrError<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (response.status === 404) {
        throw new CatalogApiError(
          'Layanan otomatis belum tersedia di alamat ini (404). Anda tetap dapat mengisi terjemahan, memakai suara browser, atau mengunggah file .mp3.',
          404
        );
      }
      throw new CatalogApiError(
        response.ok
          ? 'Respons server tidak dapat dibaca.'
          : `Permintaan gagal (${response.status}). Silakan coba lagi atau gunakan suara browser.`,
        response.status
      );
    }
  }

  if (!response.ok) {
    const code = typeof data.code === 'string' ? data.code : undefined;
    const fallbackBrowserVoice =
      data.fallbackBrowserVoice === true || response.status === 429;
    const msg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : response.status === 404
          ? 'Layanan otomatis belum ditemukan (404). Anda dapat memakai suara browser atau mengunggah file .mp3 secara manual.'
          : `Permintaan gagal (${response.status}).`;
    throw new CatalogApiError(msg, response.status, { code, fallbackBrowserVoice });
  }

  return data as T;
}

export async function translateCatalogText(payload: {
  kind: 'aturan';
  teks_id: string;
  frekuensi: string;
  waktu_makan: WaktuMakan;
  catatan?: string;
}): Promise<TranslationResult> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/catalog/translate', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonOrError<TranslationResult>(res);
}

export async function generateCatalogAudioMp3(
  bahasa: BahasaKode,
  text: string
): Promise<GeneratedAudioResult> {
  const headers = await buildAuthHeaders();
  const res = await fetch('/api/catalog/generate-audio', {
    method: 'POST',
    headers,
    body: JSON.stringify({ bahasa, text }),
  });
  return parseJsonOrError<GeneratedAudioResult>(res);
}
