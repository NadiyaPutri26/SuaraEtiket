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
  mimeType: string;
  base64: string;
  sizeBytes: number;
  sampleRate: number;
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const session = await getCurrentSession();
  if (!session?.access_token) {
    throw new Error('Sesi apoteker tidak aktif. Silakan masuk terlebih dahulu.');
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
        throw new Error(
          'Layanan otomatis belum tersedia di alamat ini (404). Anda tetap dapat mengisi terjemahan dan mengunggah file .mp3 secara manual.'
        );
      }
      throw new Error(
        response.ok
          ? 'Respons server tidak dapat dibaca.'
          : `Permintaan gagal (${response.status}). Silakan coba lagi atau unggah file .mp3 secara manual.`
      );
    }
  }

  if (!response.ok) {
    const msg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : response.status === 404
          ? 'Layanan otomatis belum ditemukan (404). Pastikan server sudah terbaru atau unggah file .mp3 secara manual.'
          : `Permintaan gagal (${response.status}).`;
    throw new Error(msg);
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
