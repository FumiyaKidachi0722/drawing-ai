// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/provider/route';
import { resolveProviderStatus } from '@/features/drawing-analysis/domain/provider-mode';

afterEach(() => vi.unstubAllEnvs());

it.each([
  [undefined, 'test'],
  ['', 'test'],
  ['test', 'test'],
  ['openai', 'openai'],
  ['OpenAI', 'invalid'],
  ['anthropic', 'invalid'],
])('resolves provider setting %s as %s', (value, expected) => {
  expect(resolveProviderStatus(value)).toBe(expected);
});

it('tells the screen which provider is configured without exposing secrets', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'openai');
  vi.stubEnv('OPENAI_API_KEY', 'sk-secret-value');
  const response = GET();
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  const text = await response.text();
  expect(JSON.parse(text)).toEqual({ provider: 'openai' });
  expect(text).not.toContain('sk-secret-value');
});

it('defaults to the fixed sample and reports invalid settings', async () => {
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', '');
  expect(await GET().json()).toEqual({ provider: 'test' });
  vi.stubEnv('DRAWING_ANALYZER_PROVIDER', 'unknown');
  expect(await GET().json()).toEqual({ provider: 'invalid' });
});
