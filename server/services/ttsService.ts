import { audioAi, LANGUAGE_META, type BahasaKode } from '../config/env.ts';
import { encodeWavToMp3 } from './mp3Encoder.ts';

export interface TtsMp3Output {
  bahasa: BahasaKode;
  model: string;
  mimeType: 'audio/mpeg';
  base64: string;
  sizeBytes: number;
  sampleRate: number;
}

const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;

export async function generateRegionalAudioMp3(
  bahasa: BahasaKode,
  text: string
): Promise<TtsMp3Output> {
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

      return {
        bahasa,
        model,
        mimeType: 'audio/mpeg',
        base64: mp3.toString('base64'),
        sizeBytes: mp3.length,
        sampleRate,
      };
    } catch (err) {
      lastErr = err;
      const raw = err instanceof Error ? err.message : String(err ?? '');
      const lower = raw.toLowerCase();
      const shouldRetry =
        lower.includes('resource_exhausted') ||
        lower.includes('429') ||
        lower.includes('503') ||
        lower.includes('overloaded');
      if (!shouldRetry) break;
    }
  }

  throw lastErr ?? new Error(`Gagal membuat audio ${langInfo.name}.`);
}
