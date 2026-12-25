import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import type { IncomingMessage, ServerResponse } from 'node:http';

type Req = IncomingMessage & { body?: unknown; method?: string; headers: Record<string, string | string[] | undefined> };
type Res = ServerResponse & {
  status?: (code: number) => Res;
  json?: (data: unknown) => void;
};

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
  const teks_id = cleanText(body.teks_id, 360);
  const frekuensi = cleanText(body.frekuensi, 40);
  const waktu_makan = cleanText(body.waktu_makan, 20);
  const catatan = cleanText(body.catatan, 160);

  if (!teks_id) {
    sendJson(res, 400, { error: 'Kalimat aturan pakai Bahasa Indonesia wajib diisi.' });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const prompt = `Buat naskah suara aturan pakai obat dalam Bahasa Indonesia yang jelas lalu terjemahkan ke 3 bahasa daerah (Jawa, Sunda, Madura) secara akurat, sopan, dan mudah dipahami pasien tunanetra atau lanjut usia:
Aturan pakai Bahasa Indonesia: ${teks_id}
Frekuensi: ${frekuensi || '-'}
Waktu makan: ${waktu_makan || '-'}
Catatan opsional: ${catatan || '-'}

Aturan terjemahan:
- Jangan mengubah jumlah dosis, frekuensi minum, maupun waktu makan (sebelum/sesudah/saat makan).
- Sertakan catatan opsional bila ada (misalnya wajib dihabiskan atau bila demam) secara akurat.
- Gunakan kalimat alami ketika dibacakan keras tanpa simbol miring atau singkatan teknis.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'Anda adalah penerjemah farmasi klinis Bahasa Indonesia ke naskah suara Bahasa Indonesia, Bahasa Jawa (krama alus sopan), Bahasa Sunda (lemes sopan), dan Bahasa Madura (halus/sopan). Keluarkan hanya JSON sesuai skema tanpa penjelasan tambahan.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            teks_id: { type: 'string', description: 'Naskah suara Bahasa Indonesia yang jelas.' },
            teks_jv: { type: 'string', description: 'Naskah Bahasa Jawa krama alus yang sopan.' },
            teks_su: { type: 'string', description: 'Naskah Bahasa Sunda lemes yang sopan.' },
            teks_mad: { type: 'string', description: 'Naskah Bahasa Madura yang sopan.' },
          },
          required: ['teks_id', 'teks_jv', 'teks_su', 'teks_mad'],
        },
      },
    });

    const rawJson = interaction.output_text?.trim() || '';
    if (!rawJson) {
      sendJson(res, 502, { error: 'Layanan terjemahan belum mengembalikan hasil. Silakan coba lagi.' });
      return;
    }

    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const result = {
      source: teks_id,
      teks_id: cleanText(parsed.teks_id, 420) || teks_id,
      teks_jv: cleanText(parsed.teks_jv, 420),
      teks_su: cleanText(parsed.teks_su, 420),
      teks_mad: cleanText(parsed.teks_mad, 420),
    };

    if (!result.teks_jv || !result.teks_su || !result.teks_mad) {
      sendJson(res, 502, { error: 'Sebagian terjemahan bahasa kosong. Silakan ulangi proses.' });
      return;
    }

    sendJson(res, 200, result);
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? 'Terjadi gangguan pada layanan terjemahan.');
    const lower = raw.toLowerCase();
    if (lower.includes('resource_exhausted') || lower.includes('429')) {
      sendJson(res, 429, { error: 'Kuota layanan sedang penuh. Tunggu sebentar lalu coba ulangi.' });
      return;
    }
    if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
      sendJson(res, 502, { error: 'Kunci GEMINI_API_KEY tidak valid atau izin ditolak. Periksa Environment Variables.' });
      return;
    }
    sendJson(res, 500, { error: raw.length > 220 ? `${raw.slice(0, 220)}…` : raw });
  }
}
