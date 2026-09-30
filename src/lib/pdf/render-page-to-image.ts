import type { PDFDocumentProxy } from 'pdfjs-dist';

import { PDF_RENDER_SCALE, renderScale } from '../image/render-limits';

export async function loadPdf(file: File) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    cMapUrl: '/pdf-assets/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdf-assets/standard_fonts/',
  });
  task.onPassword = () => {
    void task.destroy();
  };
  try {
    return await task.promise;
  } catch {
    throw new Error(
      'PDF を読み込めません。破損や暗号化がないか確認してください。暗号化 PDF は非対応です。',
    );
  }
}
export async function renderPageToImage(pdf: PDFDocumentProxy, pageNumber: number) {
  const page = await pdf.getPage(pageNumber);
  const original = page.getViewport({ scale: 1 });
  const scale = renderScale(original.width, original.height, PDF_RENDER_SCALE);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Canvas を利用できません。');
  }
  try {
    await page.render({ canvasContext: context, viewport, background: 'white' }).promise;
    return await canvasToBlob(canvas);
  } finally {
    page.cleanup();
    canvas.width = canvas.height = 0;
  }
}
export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('画像を生成できませんでした。'))),
      'image/png',
    ),
  );
}
export async function prepareImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = renderScale(bitmap.width, bitmap.height, 1);
    canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
    canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas を利用できません。');
    }
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}
