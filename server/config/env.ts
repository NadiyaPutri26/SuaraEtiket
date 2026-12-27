import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

export type BahasaKode = 'id' | 'jv' | 'su' | 'mad';

export const IS_PROD = process.env.NODE_ENV === 'production';

function readCliArg(flag: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === flag && args[i + 1]) return args[i + 1];
    if (arg.startsWith(`${flag}=`)) return arg.slice(flag.length + 1);
  }
  return undefined;
}

const cliPortRaw = readCliArg('--port');
const cliPort = cliPortRaw ? Number(cliPortRaw) : NaN;
const envPort = Number(process.env.PORT);

export const PORT =
  Number.isInteger(cliPort) && cliPort > 0 && cliPort <= 65535
    ? cliPort
    : IS_PROD && Number.isInteger(envPort) && envPort > 0 && envPort <= 65535
      ? envPort
      : Number.isInteger(envPort) && envPort > 0 && envPort <= 65535 && envPort !== 8080
        ? envPort
        : 3000;

export const HOST = readCliArg('--host') || '0.0.0.0';

export const GEMINI_API_KEY = String(process.env.GEMINI_API_KEY ?? '').trim();
export const SUPABASE_URL = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_ANON_KEY = String(
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
).trim();

// Klien Gemini khusus server (tidak pernah dikirim ke browser)
export const ai = new GoogleGenAI({
  apiKey: GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Klien khusus TTS / audio yang memakai apiVersion v1beta
export const audioAi = new GoogleGenAI({
  apiKey: GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Verifier sesi Supabase Auth (hanya memakai anon key publik, tidak pernah service_role)
export const supabaseAuthVerifier =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;

export const LANGUAGE_META: Record<BahasaKode, { name: string; register: string }> = {
  id: {
    name: 'Bahasa Indonesia',
    register: 'Bahasa Indonesia baku yang hangat, jelas, dan mudah dipahami pasien',
  },
  jv: {
    name: 'Bahasa Jawa',
    register: 'Krama Alus yang sopan, sederhana, dan mudah dipahami pasien lanjut usia',
  },
  su: {
    name: 'Bahasa Sunda',
    register: 'Sunda Lemes yang halus, sopan, dan jelas didengarkan',
  },
  mad: {
    name: 'Bahasa Madura',
    register: 'Bahasa Madura yang sopan, alami, dan mudah diikuti pasien sehari-hari',
  },
};

export function isBahasaKode(value: unknown): value is BahasaKode {
  return value === 'id' || value === 'jv' || value === 'su' || value === 'mad';
}

export function cleanText(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Terjadi gangguan pada layanan AI.');
  const lower = raw.toLowerCase();

  if (!GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'Kunci GEMINI_API_KEY belum tersedia di server (Settings > Secrets).',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 502,
      message: 'Kunci API layanan AI tidak valid atau tidak memiliki izin. Periksa di Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'Kuota layanan AI sedang penuh. Tunggu beberapa saat lalu coba ulangi.',
    };
  }
  return {
    status: 500,
    message: raw.length > 220 ? `${raw.slice(0, 220)}…` : raw,
  };
}
