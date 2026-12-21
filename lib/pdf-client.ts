import type { SheetPage } from './types';

type PdfJsModule = typeof import('pdfjs-dist');

let pdfJsPromise: Promise<PdfJsModule> | null = null;

async function getPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      return mod;
    });
  }
  return pdfJsPromise;
}

/**
 * Renders every page of a PDF (from a File, data URL, or public URL path)
 * into crisp PNG/JPEG SheetPage images right in the browser.
 */
export async function renderPdfToSheetPages(
  source: File | string,
  options?: { scale?: number; maxPages?: number; quality?: number }
): Promise<SheetPage[]> {
  const scale = options?.scale ?? 1.9;
  const maxPages = options?.maxPages ?? 10;
  const quality = options?.quality ?? 0.9;

  const pdfjs = await getPdfJs();

  let data: ArrayBuffer | string;
  if (typeof source === 'string') {
    if (source.startsWith('data:')) {
      const base64Part = source.split(',')[1] ?? '';
      const bin = window.atob(base64Part);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      data = bytes.buffer;
    } else {
      const res = await fetch(source);
      if (!res.ok) throw new Error(`خواندن فایل PDF ناموفق بود (${res.status})`);
      data = await res.arrayBuffer();
    }
  } else {
    data = await source.arrayBuffer();
  }

  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;
  const total = Math.min(pdf.numPages, maxPages);
  const pages: SheetPage[] = [];

  for (let p = 1; p <= total; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    const imageUrl = canvas.toDataURL('image/jpeg', quality);
    pages.push({
      pageIndex: p - 1,
      imageUrl,
      aspectRatio: viewport.width / viewport.height,
    });
  }

  return pages;
}

/** Exports an array of rendered JPEG data URLs into one crisp multi-page PDF download. */
export async function exportPagesAsPdf(
  pageJpegDataUrls: string[],
  pageAspectRatios: number[],
  filename: string
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  if (pageJpegDataUrls.length === 0) return;

  const firstRatio = pageAspectRatios[0] || 0.707;
  const orientation = firstRatio > 1 ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  pageJpegDataUrls.forEach((dataUrl, idx) => {
    const ratio = pageAspectRatios[idx] || firstRatio;
    const isLand = ratio > 1;
    if (idx > 0) {
      pdf.addPage('a4', isLand ? 'landscape' : 'portrait');
    }
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    let imgW = pw;
    let imgH = pw / ratio;
    if (imgH > ph) {
      imgH = ph;
      imgW = ph * ratio;
    }
    const x = (pw - imgW) / 2;
    const y = (ph - imgH) / 2;
    pdf.addImage(dataUrl, 'JPEG', x, y, imgW, imgH, undefined, 'FAST');
  });

  pdf.save(filename);
}
