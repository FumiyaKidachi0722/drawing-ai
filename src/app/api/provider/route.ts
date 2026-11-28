import { resolveProviderStatus } from '@/features/drawing-analysis/domain/provider-mode';

export const runtime = 'nodejs';
// The setting is read from the server environment on every request.
export const dynamic = 'force-dynamic';
/** Tells the screen whether it is showing the fixed sample or the real OpenAI integration. */
export function GET() {
  return Response.json(
    { provider: resolveProviderStatus(process.env.DRAWING_ANALYZER_PROVIDER) },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
