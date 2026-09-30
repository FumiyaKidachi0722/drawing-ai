import { copyFileSync, cpSync, mkdirSync } from 'node:fs';

mkdirSync('public', { recursive: true });
copyFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'public/pdf.worker.min.mjs');
// Japanese character maps and fallback fonts are served locally, without a CDN.
for (const directory of ['cmaps', 'standard_fonts']) {
  cpSync(`node_modules/pdfjs-dist/${directory}`, `public/pdf-assets/${directory}`, {
    recursive: true,
  });
}
