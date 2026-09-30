// @vitest-environment node
import type * as OpenAIModule from 'openai';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { maxDuration, POST } from '@/app/api/analyze/route';

const { parse, clientOptions } = vi.hoisted(() => ({ parse: vi.fn(), clientOptions: vi.fn() }));
vi.mock('openai', async (importOriginal) => {
  const original = await importOriginal<typeof OpenAIModule>();
  class MockOpenAI extends original.default {
    constructor(options: OpenAIModule.ClientOptions) {
      super({ apiKey: 'test' });
      clientOptions(options);
      this.responses.parse = parse;
    }
  }
  return { ...original, default: MockOpenAI };
});
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]);
function request(page = '1', bytes = png, type = 'image/png') {
  const form = new FormData();
  form.append('image', new Blob([bytes], { type }), 'drawing');
  form.append('pageNumber', page);
  return new Request('http://localhost/api/analyze', { method: 'POST', body: form });
}
beforeEach(() => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'test');
  parse.mockReset();
});
afterEach(() => vi.unstubAllEnvs());
it('returns validated result with requested page', async () => {
  const response = await POST(request('2'));
  expect(response.status).toBe(200);
  expect((await response.json()).pageNumber).toBe(2);
});
it.each(['0', '-1', '1.2', 'Infinity', '', '9007199254740993'])(
  'rejects invalid page %s',
  async (page) => {
    expect((await POST(request(page))).status).toBe(400);
  },
);
it('rejects MIME spoofing and PDF', async () => {
  expect((await POST(request('1', new Uint8Array([1, 2, 3])))).status).toBe(400);
  expect((await POST(request('1', png, 'application/pdf'))).status).toBe(400);
});
it('limits streamed bodies', async () => {
  const response = await POST(
    new Request('http://localhost/api/analyze', {
      method: 'POST',
      body: new Uint8Array(11 * 1024 * 1024),
    }),
  );
  expect(response.status).toBe(413);
});
it('reports missing key without exposing secrets', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', '');
  expect((await POST(request())).status).toBe(503);
});
it('handles empty and malformed structured outputs', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', 'secret-test-key');
  for (const output of [null, { elements: [] }]) {
    parse.mockResolvedValue({ status: 'completed', output_parsed: output });
    const response = await POST(request());
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('secret-test-key');
  }
});
it('maps provider rate limits and timeouts', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', 'test');
  const { default: OpenAI } = await import('openai');
  parse.mockRejectedValue(new OpenAI.APIConnectionTimeoutError());
  expect((await POST(request())).status).toBe(504);
  parse.mockRejectedValue(
    new OpenAI.RateLimitError(429, undefined, 'sensitive response', new Headers()),
  );
  const response = await POST(request());
  expect(response.status).toBe(429);
  expect(await response.text()).not.toContain('sensitive response');
});

it('validates crop metadata before calling the provider', async () => {
  for (const view of [
    'not-json',
    JSON.stringify({ kind: 'tile', bounds: { x: 0.9, y: 0, width: 0.2, height: 1 } }),
    JSON.stringify({ kind: 'tile', bounds: { x: 0, y: 0, width: 0, height: 1 } }),
    JSON.stringify({ kind: 'overview', bounds: { x: 0, y: 0, width: 0.5, height: 1 } }),
  ]) {
    const form = await request().formData();
    form.set('view', view);
    expect(
      (await POST(new Request('http://localhost/api/analyze', { method: 'POST', body: form })))
        .status,
    ).toBe(400);
  }
});
it('returns validated tile-local fixture coordinates', async () => {
  const form = await request('2').formData();
  form.set(
    'view',
    JSON.stringify({ kind: 'tile', bounds: { x: 0.1, y: 0.2, width: 0.5, height: 0.5 } }),
  );
  const response = await POST(
    new Request('http://localhost/api/analyze', { method: 'POST', body: form }),
  );
  expect(response.status).toBe(200);
  const data = await response.json();
  expect(data.pageNumber).toBe(2);
  expect(data.elements[0].bbox.x).toBeCloseTo(0.2);
  expect(data.elements[0].bbox.width).toBeCloseTo(0.5);
});
it('treats authentication/model failures as configuration errors', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', 'test');
  const { default: OpenAI } = await import('openai');
  parse.mockRejectedValue(
    new OpenAI.AuthenticationError(401, undefined, 'private authentication detail', new Headers()),
  );
  const response = await POST(request());
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain('private authentication detail');
});
it('uses the extended strict output contract and tile-specific prompt', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', 'test');
  parse.mockResolvedValue({
    status: 'completed',
    output_parsed: {
      documentType: 'architectural_drawing',
      pageNumber: 1,
      summary: 'test',
      elements: [],
      warnings: [],
    },
  });
  const form = await request().formData();
  form.set(
    'view',
    JSON.stringify({ kind: 'tile', bounds: { x: 0, y: 0, width: 0.5, height: 0.5 } }),
  );
  const response = await POST(
    new Request('http://localhost/api/analyze', { method: 'POST', body: form }),
  );
  expect(response.status).toBe(200);
  const [body, options] = parse.mock.calls[0];
  expect(body.instructions).toContain('1実体につき1 DrawingElement');
  expect(body.input[0].content[0].text).toContain('拡大タイル');
  expect(body.text.format.strict).toBe(true);
  const properties = body.text.format.schema.properties.elements.items.properties.properties;
  expect(properties.required).toEqual(
    expect.arrayContaining(['roomNumber', 'areaSqm', 'normalizedText']),
  );
  expect(options.signal).toBeInstanceOf(AbortSignal);
});

it('allows ten minutes for AI with deployment headroom and no automatic retries', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', 'test');
  parse.mockResolvedValue({
    status: 'completed',
    output_parsed: {
      documentType: 'unknown',
      pageNumber: 1,
      summary: '',
      elements: [],
      warnings: [],
    },
  });
  expect((await POST(request())).status).toBe(200);
  expect(clientOptions).toHaveBeenLastCalledWith(
    expect.objectContaining({ timeout: 600_000, maxRetries: 0 }),
  );
  expect(maxDuration * 1000).toBeGreaterThan(600_000);
});
