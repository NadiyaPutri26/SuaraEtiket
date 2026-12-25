import { Router, type Request, type Response } from 'express';
import { GEMINI_API_KEY, supabaseAuthVerifier } from '../config/env.ts';

export const healthRoutes = Router();

healthRoutes.get('/', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    supabaseConfigured: Boolean(supabaseAuthVerifier),
    aiConfigured: Boolean(GEMINI_API_KEY),
  });
});
