import type { NextFunction, Request, Response } from 'express';
import { supabaseAuthVerifier } from '../config/env.ts';

const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 40;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) return false;
  entry.count += 1;
  return true;
}

export async function requirePharmacist(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const ipKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon')
    .split(',')[0]
    .trim();

  if (!checkRateLimit(ipKey)) {
    res.status(429).json({
      error: 'Terlalu banyak permintaan dalam satu menit. Tunggu sebentar lalu coba lagi.',
    });
    return;
  }

  if (!supabaseAuthVerifier) {
    res.status(503).json({
      error: 'Koneksi Supabase belum aktif di server. Atur VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY terlebih dahulu.',
    });
    return;
  }

  const authHeader = String(req.headers.authorization ?? '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({
      error: 'Sesi apoteker tidak ditemukan. Silakan masuk terlebih dahulu.',
    });
    return;
  }

  try {
    const { data, error } = await supabaseAuthVerifier.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({
        error: 'Sesi apoteker tidak valid atau sudah berakhir. Silakan login ulang.',
      });
      return;
    }
    res.locals.userId = data.user.id;
    next();
  } catch {
    res.status(401).json({ error: 'Gagal memverifikasi sesi apoteker.' });
  }
}
