import { readFile } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

function pdfFixture() {
  const content = 'BT /F1 24 Tf 60 220 Td (W-01 Floor plan) Tj ET 60 60 220 120 re S';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 7\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('')}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}
for (const format of ['png', 'jpeg'] as const) {
  test(`${format}: upload, analyze, select, edit and export`, async ({ page }) => {
    await page.goto('/');
    const data = await page.evaluate((format) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 800;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 1200, 800);
      ctx.strokeStyle = '#263b35';
      ctx.lineWidth = 5;
      ctx.strokeRect(110, 100, 940, 590);
      ctx.strokeRect(130, 120, 900, 550);
      ctx.beginPath();
      ctx.moveTo(570, 120);
      ctx.lineTo(570, 670);
      ctx.moveTo(130, 420);
      ctx.lineTo(1030, 420);
      ctx.stroke();
      ctx.font = '26px sans-serif';
      ctx.fillStyle = '#263b35';
      ctx.fillText('W-01 GB-R 12.5', 245, 260);
      ctx.fillText('ROOM 01', 240, 510);
      ctx.fillText('ROOM 02', 700, 510);
      ctx.fillText('4500', 530, 740);
      return canvas.toDataURL(`image/${format}`).split(',')[1];
    }, format);
    await page.getByLabel('図面ファイル').setInputFiles({
      name: `plan.${format}`,
      mimeType: `image/${format}`,
      buffer: Buffer.from(data, 'base64'),
    });
    await page.getByRole('button', { name: '解析画面へ →' }).click();
    await expect(page.getByAltText('解析対象の図面')).toBeVisible();
    await page.getByRole('button', { name: '解析開始', exact: true }).click();
    const box = page.getByTestId('bbox-test-wall-01');
    await expect(box).toBeVisible();
    await expect(page.getByText('検出 1件 ／ 要確認 0件')).toBeVisible();
    await page.getByLabel('要確認のみ表示').check();
    await expect(
      page.getByText('条件に一致する要素はありません。フィルターを変更してください。'),
    ).toBeVisible();
    await expect(box).not.toBeVisible();
    await page.getByLabel('要確認のみ表示').uncheck();
    await expect(box).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(box.locator('span')).toBeHidden();
    await box.hover();
    await expect(box.locator('span')).toBeVisible();
    await page.mouse.move(0, 0);
    await box.focus();
    await expect(box.locator('span')).toBeVisible();
    await page.getByLabel('confidenceで絞り込み').selectOption('0.7');
    await expect(box).not.toBeVisible();
    await page.getByRole('button', { name: 'フィルターをリセット' }).click();
    await page.getByText('type別表示（複数選択）', { exact: true }).click();
    await page.getByLabel('wall', { exact: true }).uncheck();
    await expect(box).not.toBeVisible();
    await page.getByLabel('wall', { exact: true }).check();
    await expect(box).toBeVisible();
    await page.getByText('直近の解析状況：', { exact: false }).click();
    await page.getByRole('button', { name: 'ページ全体の位置' }).click();
    await expect(page.getByRole('img', { name: 'ページ全体の範囲' })).toBeVisible();
    await page.getByRole('button', { name: '領域の強調を解除' }).click();
    await expect(page.getByRole('img', { name: 'ページ全体の範囲' })).not.toBeVisible();
    const item = page.getByRole('button', { name: /AI confidence/ });
    await item.click();
    await expect(box).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('label', { exact: true }).fill('W-03');
    await page.getByLabel('thicknessMm').fill('15');
    await page.getByRole('button', { name: '変更を保存' }).click();
    await expect(item).toContainText('W-03');
    await box.click();
    await expect(item).toHaveAttribute('aria-pressed', 'true');
    await page.getByLabel('wall', { exact: true }).uncheck();
    await expect(box).not.toBeVisible();
    await expect(page.getByLabel('label', { exact: true })).not.toBeVisible();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON Export' }).click();
    const download = await downloadPromise;
    const result = JSON.parse(await readFile((await download.path())!, 'utf8'));
    expect(result.elements[0].label).toBe('W-03');
    expect(result.elements[0].properties.thicknessMm).toBe(15);
    await page.getByRole('button', { name: 'フィルターをリセット' }).click();
    await expect(box).toBeVisible();
    await expect(box).toHaveAttribute('aria-pressed', 'false');
  });
}
test('sample trial: one click to analysis, review, edit and JSON export', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('provider-badge')).toContainText('固定サンプル（Test Provider）');
  await expect(page.getByTestId('provider-notice')).toContainText('実AIの結果ではありません');
  await page.getByRole('button', { name: /サンプル図面で試す/ }).click();
  // No "解析開始" click: the fixed sample analysis starts by itself.
  const box = page.getByTestId('bbox-test-wall-01');
  await expect(box).toBeVisible();
  await expect(page.getByText(/サンプル図面（架空の平面図/)).toBeVisible();
  await expect(page.getByTestId('provider-badge')).toContainText('固定サンプル（Test Provider）');
  await expect(page.getByTestId('result-source')).toContainText(
    '固定サンプルの結果です。実AIの結果ではありません。',
  );
  const current = page.locator('.workflow [aria-current="step"]');
  await expect(current).toContainText('候補を確認');
  await expect(page.getByText(/候補をクリックすると/)).toBeVisible();
  await expect(page.getByRole('button', { name: '変更を保存' })).toHaveCount(0);
  // The fixed W-01 box lands on the W-01 tag of the bundled sample drawing.
  const image = await page.getByAltText('解析対象の図面').boundingBox();
  const frame = await box.boundingBox();
  expect(frame!.x - image!.x).toBeCloseTo(image!.width * 0.2, -1);
  expect(frame!.y - image!.y).toBeCloseTo(image!.height * 0.3, -1);
  await box.click();
  await expect(current).toContainText('項目を修正');
  await page.getByLabel('label', { exact: true }).fill('W-01A');
  await page.getByLabel('thicknessMm').fill('15');
  await page.getByRole('button', { name: '変更を保存' }).click();
  await expect(page.getByText(/この画面内のみ/)).toBeVisible();
  await expect(current).toContainText('JSONを出力');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'JSON Export' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('drawing-page-1.json');
  const result = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(result.elements[0].label).toBe('W-01A');
  expect(result.elements[0].properties.thicknessMm).toBe(15);
  expect(result.elements[0].rawText).toBe('W-01 GB-R 12.5');
  await page.screenshot({ path: 'docs/screenshot.png', fullPage: true });
});
test('real API mode is shown and is never started without a click', async ({ page }) => {
  let analyzeRequests = 0;
  // Both endpoints are stubbed: no real OpenAI request can happen in this test.
  await page.route('**/api/provider', (route) => route.fulfill({ json: { provider: 'openai' } }));
  await page.route('**/api/analyze', (route) => {
    analyzeRequests += 1;
    return route.fulfill({ status: 503, json: { error: 'OPENAI_API_KEY が設定されていません。' } });
  });
  await page.goto('/');
  await expect(page.getByTestId('provider-badge')).toContainText('実API（OpenAI連携）');
  await expect(page.getByTestId('provider-notice')).toContainText('API利用料が発生');
  await page.getByRole('button', { name: /サンプル図面を開く/ }).click();
  await expect(page.getByAltText('解析対象の図面')).toBeVisible();
  await expect(page.getByTestId('provider-badge')).toContainText('実API（OpenAI連携）');
  await expect(page.locator('.workflow [aria-current="step"]')).toContainText('解析する');
  await expect(page.getByRole('button', { name: '解析開始', exact: true })).toBeEnabled();
  await page.waitForTimeout(500);
  expect(analyzeRequests).toBe(0);
  await page.getByRole('button', { name: '解析開始', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'OPENAI_API_KEY が設定されていません。' }),
  ).toBeVisible();
  await expect(page.getByText(/APIキー・モデル名と利用上限を確認/)).toBeVisible();
  expect(analyzeRequests).toBe(1);
});
test('PDF pages retain separate analyses and edits', async ({ page }) => {
  await page.goto('/');
  await page
    .getByLabel('図面ファイル')
    .setInputFiles({ name: 'two-pages.pdf', mimeType: 'application/pdf', buffer: pdfFixture() });
  await page.getByRole('button', { name: '解析画面へ →' }).click();
  await expect(page.getByText('Page 1 / 2')).toBeVisible();
  await expect(page.getByAltText('解析対象の図面')).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByAltText('解析対象の図面')
        .evaluate((image) => (image as HTMLImageElement).naturalWidth),
    )
    .toBe(1600);
  await page.getByRole('button', { name: '解析開始', exact: true }).click();
  await expect(page.getByTestId('bbox-test-wall-01')).toBeVisible();
  await page.getByRole('button', { name: /AI confidence/ }).click();
  await page.getByLabel('label', { exact: true }).fill('FIRST-PAGE');
  await page.getByRole('button', { name: '変更を保存' }).click();
  await page.getByRole('button', { name: '次へ' }).click();
  await expect(page.getByText('Page 2 / 2')).toBeVisible();
  await expect(page.getByTestId('bbox-test-wall-01')).toHaveCount(0);
  await page.getByRole('button', { name: '解析開始', exact: true }).click();
  await expect(page.getByTestId('bbox-test-wall-01')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'JSON Export' }).click();
  const download = await downloadPromise;
  expect(JSON.parse(await readFile((await download.path())!, 'utf8')).pageNumber).toBe(2);
  await page.getByRole('button', { name: '前へ' }).click();
  await expect(page.getByRole('button', { name: /AI confidence/ })).toContainText('FIRST-PAGE');
});
test('direct access and corrupt files have recoverable errors', async ({ page }) => {
  await page.goto('/analyze');
  await expect(page.getByRole('link', { name: 'アップロードへ戻る' })).toBeVisible();
  await expect(page.getByRole('button', { name: /サンプル図面で試す/ })).toBeVisible();
  await page.goto('/');
  await page.getByLabel('図面ファイル').setInputFiles({
    name: 'broken.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nbroken'),
  });
  await page.getByRole('button', { name: '解析画面へ →' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'PDF を読み込めません' })).toBeVisible();
});
test('API rejects invalid images and page numbers', async ({ request }) => {
  const malformed = await request.post('/api/analyze', {
    multipart: {
      image: { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('fake') },
      pageNumber: '1',
    },
  });
  expect(malformed.status()).toBe(400);
  const invalidPage = await request.post('/api/analyze', {
    multipart: {
      image: { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('fake') },
      pageNumber: '0',
    },
  });
  expect(invalidPage.status()).toBe(400);
});

test('overlapping crops use original pixels and merge separate door tags into page coordinates', async ({
  page,
}) => {
  const inputs: { kind: string; width: number; height: number }[] = [];
  await page.route('**/api/analyze', async (route) => {
    const request = route.request();
    const form = await new Response(new Uint8Array(request.postDataBuffer() ?? []), {
      headers: { 'content-type': request.headers()['content-type'] },
    }).formData();
    const view = JSON.parse(String(form.get('view')));
    const image = form.get('image') as File;
    const header = new DataView(await image.arrayBuffer());
    inputs.push({ kind: view.kind, width: header.getUint32(16), height: header.getUint32(20) });
    const region = view.bounds;
    const tags = [
      { id: 'door-02', text: 'D02', x: 0.49, y: 0.49 },
      { id: 'door-03', text: 'D03', x: 0.7, y: 0.3 },
      { id: 'door-04', text: 'D04', x: 0.2, y: 0.7 },
    ];
    const elements = tags
      .filter(
        (tag) =>
          tag.x >= region.x &&
          tag.y >= region.y &&
          tag.x + 0.02 <= region.x + region.width &&
          tag.y + 0.02 <= region.y + region.height,
      )
      .map((tag) => ({
        id: tag.id,
        type: 'door',
        label: tag.text,
        rawText: tag.text,
        bbox: {
          x: (tag.x - region.x) / region.width,
          y: (tag.y - region.y) / region.height,
          width: 0.02 / region.width,
          height: 0.02 / region.height,
        },
        properties: {
          material: null,
          thicknessMm: null,
          dimensionMm: null,
          roomName: null,
          roomNumber: null,
          areaSqm: null,
          normalizedText: tag.text,
        },
        confidence: 0.6,
        notes: null,
      }));
    await route.fulfill({
      json: {
        documentType: 'architectural_drawing',
        pageNumber: 1,
        summary: 'door tags',
        elements,
        warnings: [],
      },
    });
  });
  await page.goto('/');
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2200;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'white';
    context.fillRect(0, 0, 3000, 2200);
    context.fillStyle = 'black';
    context.font = '24px sans-serif';
    context.fillText('D02', 1470, 1078);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('図面ファイル').setInputFiles({
    name: 'large-plan.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  });
  await page.getByRole('button', { name: '解析画面へ →' }).click();
  await page.getByRole('button', { name: '解析開始', exact: true }).click();
  await expect(page.getByRole('button', { name: '再解析', exact: true })).toBeEnabled();
  expect(inputs[0]).toEqual({ kind: 'overview', width: 2400, height: 1760 });
  expect(inputs.length).toBeGreaterThan(2);
  expect(
    inputs
      .slice(1)
      .every((input) => input.kind === 'tile' && input.width <= 1536 && input.height <= 1536),
  ).toBe(true);
  await expect(page.locator('.bbox')).toHaveCount(3);
  await page.getByTestId('bbox-door-02').click();
  await expect(page.getByRole('button', { name: /D02.*AI confidence/s })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'JSON Export' }).click();
  const download = await downloading;
  const result = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(result.elements).toHaveLength(3);
  const d02 = result.elements.find((element: { id: string }) => element.id === 'door-02');
  expect(d02.bbox.x).toBeCloseTo(0.49);
  expect(d02.bbox.y).toBeCloseTo(0.49);
  expect(d02.bbox.width).toBeCloseTo(0.02);
  expect(d02.rawText).toBe('D02');
});
