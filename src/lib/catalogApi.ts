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
      throw new Error(
        response.ok ? 'Respons server tidak valid.' : `Permintaan gagal (${response.status}).`
      );
    }
  }

  if (!response.ok) {
    const msg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `Permintaan gagal (${response.status}).`;
    throw new Error(msg);
  }

  return data as T;
}

export async function translateCatalogText(
  payload:
    | { kind: 'obat'; nama: string; dosis: string; bentuk: string; pelafalan?: string }
    | {
        kind: 'aturan';
        teks_id: string;
        frekuensi: string;
        waktu_makan: WaktuMakan;
        catatan?: string;
      }
): Promise<TranslationResult> {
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
