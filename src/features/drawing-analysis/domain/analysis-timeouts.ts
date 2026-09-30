// Each overview/tile request gets its own budget, not the entire page.
export const AI_ANALYSIS_TIMEOUT_MS = 10 * 60 * 1000;
// Allow the route to return the provider timeout before the browser stops waiting.
// Keep above app/api/analyze/route.ts maxDuration (660 seconds).
export const ANALYSIS_REQUEST_TIMEOUT_MS = AI_ANALYSIS_TIMEOUT_MS + 90_000;
