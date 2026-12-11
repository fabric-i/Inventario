import Jimp from 'jimp';
import fs from 'fs';
import path from 'path';
import { Product, VisualMatch } from '../types';

const GRID_SIZE = 4; // 4x4 spatial grid
const WORK_SIZE = 32; // 32x32 working canvas

/**
 * Computes a normalized 112-dimensional visual descriptor from an image buffer:
 * - 4x4 spatial RGB + luminance averages (64 dims, center-weighted)
 * - 32-bin quantized RGB color histogram (32 dims)
 * - 4x4 horizontal/vertical gradient edge magnitudes (16 dims)
 */
export async function extractVisualSignature(buffer: Buffer): Promise<number[]> {
  const image = await Jimp.read(buffer);
  image.resize(WORK_SIZE, WORK_SIZE);

  const cellSize = WORK_SIZE / GRID_SIZE; // 8px
  const spatialFeatures: number[] = [];
  const edgeFeatures: number[] = [];
  const colorHist = new Array<number>(32).fill(0);

  // Center weights favor the shoe in the middle of the frame over background edges
  const cellWeights = [
    0.7, 0.9, 0.9, 0.7,
    0.9, 1.3, 1.3, 0.9,
    0.9, 1.3, 1.3, 0.9,
    0.7, 0.9, 0.9, 0.7,
  ];

  const getRgb = (x: number, y: number) => {
    const idx = image.getPixelIndex(
      Math.max(0, Math.min(WORK_SIZE - 1, x)),
      Math.max(0, Math.min(WORK_SIZE - 1, y))
    );
    return {
      r: image.bitmap.data[idx] / 255,
      g: image.bitmap.data[idx + 1] / 255,
      b: image.bitmap.data[idx + 2] / 255,
    };
  };

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumLum = 0;
      let sumEdge = 0;
      const count = cellSize * cellSize;
      const weight = cellWeights[gy * GRID_SIZE + gx];

      for (let py = 0; py < cellSize; py++) {
        for (let px = 0; px < cellSize; px++) {
          const x = gx * cellSize + px;
          const y = gy * cellSize + py;
          const { r, g, b } = getRgb(x, y);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          sumR += r;
          sumG += g;
          sumB += b;
          sumLum += lum;

          // 32-bin RGB quantization (4 levels R x 4 levels G x 2 levels B)
          const rq = Math.min(3, Math.floor(r * 4));
          const gq = Math.min(3, Math.floor(g * 4));
          const bq = Math.min(1, Math.floor(b * 2));
          colorHist[rq * 8 + gq * 2 + bq] += weight;

          // Simple gradient magnitude for shape/texture
          const right = getRgb(x + 1, y);
          const down = getRgb(x, y + 1);
          const lumR = 0.299 * right.r + 0.587 * right.g + 0.114 * right.b;
          const lumD = 0.299 * down.r + 0.587 * down.g + 0.114 * down.b;
          sumEdge += Math.abs(lumR - lum) + Math.abs(lumD - lum);
        }
      }

      spatialFeatures.push(
        (sumR / count) * weight,
        (sumG / count) * weight,
        (sumB / count) * weight,
        (sumLum / count) * weight
      );
      edgeFeatures.push((sumEdge / count) * weight);
    }
  }

  const normalize = (vec: number[]): number[] => {
    const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0)) || 1;
    return vec.map((v) => v / norm);
  };

  // Balance contribution of spatial layout, color histogram, and edge silhouette
  const normSpatial = normalize(spatialFeatures).map((v) => v * 1.0);
  const normHist = normalize(colorHist).map((v) => v * 1.2);
  const normEdge = normalize(edgeFeatures).map((v) => v * 0.8);

  return normalize([...normSpatial, ...normHist, ...normEdge]);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

export interface ProductWithSignature {
  product: Product;
  signature: number[] | null;
}

/**
 * Ranks catalog products by visual similarity against a query photo.
 * Uses local visual signatures and optionally re-ranks top candidates with Gemini Vision if GEMINI_API_KEY is set.
 */
export async function rankVisualMatches(
  queryBuffer: Buffer,
  catalog: ProductWithSignature[],
  uploadsDir: string,
  limit = 5
): Promise<VisualMatch[]> {
  const querySig = await extractVisualSignature(queryBuffer);

  const localScored: VisualMatch[] = [];
  for (const item of catalog) {
    if (!item.signature || item.signature.length === 0) continue;
    const sim = cosineSimilarity(querySig, item.signature);
    localScored.push({
      product: item.product,
      similarity: Math.round(sim * 1000) / 10,
      source: 'local',
    });
  }

  localScored.sort((a, b) => b.similarity - a.similarity);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || localScored.length === 0) {
    return localScored.slice(0, limit);
  }

  // Optional Gemini multimodal re-ranking for top candidates
  try {
    const candidates = localScored.slice(0, Math.min(8, localScored.length));
    const geminiRanked = await rerankWithGemini(queryBuffer, candidates, uploadsDir, apiKey);
    if (geminiRanked.length > 0) {
      return geminiRanked.slice(0, limit);
    }
  } catch (err) {
    console.warn('Gemini rerank failed, falling back to local visual search:', err);
  }

  return localScored.slice(0, limit);
}

async function rerankWithGemini(
  queryBuffer: Buffer,
  candidates: VisualMatch[],
  uploadsDir: string,
  apiKey: string
): Promise<VisualMatch[]> {
  const parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [
    {
      text:
        'Eres un asistente experto en calzado. La primera imagen es la foto tomada por un vendedor en tienda. ' +
        'Las siguientes imágenes pertenecen al catálogo. Devuelve ÚNICAMENTE un JSON válido con formato: ' +
        '{"matches":[{"id":number,"score":number}]} ordenado de mayor a menor similitud (score de 0 a 100). ' +
        'Considera tipo de calzado (sandalia, zapatilla, bota), color, suela y correas.',
    },
    {
      inline_data: {
        mime_type: 'image/jpeg',
        data: queryBuffer.toString('base64'),
      },
    },
  ];

  for (const c of candidates) {
    parts.push({
      text: `Producto ID ${c.product.id}: ${c.product.name} (${c.product.brand}, ${c.product.category}, color ${c.product.color})`,
    });
    if (c.product.image_url) {
      const filename = path.basename(c.product.image_url);
      const filePath = path.join(uploadsDir, filename);
      if (fs.existsSync(filePath)) {
        const imgBuf = fs.readFileSync(filePath);
        const ext = path.extname(filename).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
        parts.push({
          inline_data: {
            mime_type: mime,
            data: imgBuf.toString('base64'),
          },
        });
      }
    }
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`Gemini API HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return [];

  const parsed = JSON.parse(text) as { matches?: Array<{ id: number; score: number }> };
  if (!Array.isArray(parsed.matches)) return [];

  const byId = new Map(candidates.map((c) => [c.product.id, c]));
  const result: VisualMatch[] = [];
  for (const m of parsed.matches) {
    const hit = byId.get(m.id);
    if (hit) {
      result.push({
        product: hit.product,
        similarity: Math.max(0, Math.min(100, Math.round(m.score * 10) / 10)),
        source: 'gemini',
      });
    }
  }
  return result;
}
