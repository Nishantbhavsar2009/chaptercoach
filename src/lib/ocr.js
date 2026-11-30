// Photo -> text with tesseract.js (WASM OCR, runs in the browser; language data is fetched from the tesseract CDN once).
import { normalizePassage } from './text.js';

async function downscale(file, maxSide = 2000) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  if (scale === 1) return file;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? file), 'image/png'));
}

/** Common OCR artefacts in textbook scans. */
export function cleanOcr(text) {
  return normalizePassage(
    text.replace(/[|¦]/g, 'I').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/^\s*\d{1,3}\s*$/gm, '').replace(/­/g, ''),
  );
}

export async function ocrImage(file, { onProgress } = {}) {
  if (!/^image\//.test(file.type)) throw new Error('Please choose an image file (photo or screenshot).');
  if (file.size > 15_000_000) throw new Error('Image is larger than 15 MB — please use a smaller photo.');
  const Tesseract = (await import('tesseract.js')).default;
  const img = await downscale(file);
  const res = await Tesseract.recognize(img, 'eng', { logger: (m) => { if (m.status === 'recognizing text') onProgress?.(m.progress); } });
  return { text: cleanOcr(res.data.text), confidence: res.data.confidence };
}
