import { ai, cleanText } from '../config/env.ts';

export type TranslateInput =
  | {
      kind: 'obat';
      nama: string;
      dosis: string;
      bentuk: string;
      pelafalan?: string;
    }
  | {
      kind: 'aturan';
      teks_id: string;
      frekuensi: string;
      waktu_makan: string;
      catatan?: string;
    };

export interface TranslateOutput {
  source: string;
  teks_id: string;
  teks_jv: string;
  teks_su: string;
  teks_mad: string;
}

export async function translateCatalogToRegional(input: TranslateInput): Promise<TranslateOutput> {
  let prompt = '';
  let source = '';

  if (input.kind === 'obat') {
    const pelafalan = cleanText(input.pelafalan, 240);
    source = pelafalan || `${input.nama} ${input.dosis}, ${input.bentuk}`;
    prompt = `Buat naskah suara etiket obat pendek dalam 4 bahasa (Bahasa Indonesia, Jawa, Sunda, dan Madura) berdasarkan data berikut (tanpa data pribadi pasien):
Nama obat: ${input.nama}
Dosis: ${input.dosis}
Bentuk sediaan: ${input.bentuk}
Teks sumber Bahasa Indonesia: ${source}

Aturan naskah:
- Pertahankan nama obat dan angka dosis agar akurat dan mudah diucapkan oleh sistem suara.
- Tulis satuan dosis dengan jelas agar terbaca wajar (misalnya "500 miligram", bukan singkatan ambigu).
- Gunakan kalimat pendek satu baris yang ramah didengar pasien.`;
  } else {
    source = input.teks_id;
    prompt = `Buat naskah suara aturan pakai obat dalam Bahasa Indonesia yang jelas lalu terjemahkan ke 3 bahasa daerah (Jawa, Sunda, Madura) secara akurat, sopan, dan mudah dipahami pasien tunanetra atau lanjut usia:
Aturan pakai Bahasa Indonesia: ${input.teks_id}
Frekuensi: ${input.frekuensi || '-'}
Waktu makan: ${input.waktu_makan || '-'}
Catatan opsional: ${input.catatan || '-'}

Aturan terjemahan:
- Jangan mengubah jumlah dosis, frekuensi minum, maupun waktu makan (sebelum/sesudah/saat makan).
- Sertakan catatan opsional bila ada (misalnya wajib dihabiskan atau bila demam) secara akurat.
- Gunakan kalimat alami ketika dibacakan keras tanpa simbol miring atau singkatan teknis.`;
  }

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
          teks_id: {
            type: 'string',
            description: 'Naskah suara Bahasa Indonesia yang jelas dan mudah dilafalkan.',
          },
          teks_jv: {
            type: 'string',
            description: 'Naskah dalam Bahasa Jawa krama alus yang sopan dan mudah dilafalkan.',
          },
          teks_su: {
            type: 'string',
            description: 'Naskah dalam Bahasa Sunda lemes yang sopan dan mudah dilafalkan.',
          },
          teks_mad: {
            type: 'string',
            description: 'Naskah dalam Bahasa Madura yang sopan dan mudah dilafalkan.',
          },
        },
        required: ['teks_id', 'teks_jv', 'teks_su', 'teks_mad'],
      },
    },
  });

  const rawJson = interaction.output_text?.trim() || '';
  if (!rawJson) {
    throw new Error('Model tidak mengembalikan hasil terjemahan. Silakan coba ulangi.');
  }

  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const teks_id = cleanText(parsed.teks_id, 420) || source;
  const teks_jv = cleanText(parsed.teks_jv, 420);
  const teks_su = cleanText(parsed.teks_su, 420);
  const teks_mad = cleanText(parsed.teks_mad, 420);

  if (!teks_id || !teks_jv || !teks_su || !teks_mad) {
    throw new Error('Sebagian terjemahan bahasa kosong. Silakan ulangi proses.');
  }

  return { source, teks_id, teks_jv, teks_su, teks_mad };
}
