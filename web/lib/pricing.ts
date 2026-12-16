import type { CollectionRunRow } from "./db";

// List prices (USD per 1M tokens) used for the cost estimate on the collect page.
// Cache writes (5-minute TTL) bill at 1.25x input. Check current prices in the Claude Console.
const PRICES: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
};
const WEB_SEARCH_PER_REQUEST = 10 / 1000;

/** Estimated cost of one run in USD, or null when the model's price is unknown. */
export function estimateRunCostUSD(run: CollectionRunRow): number | null {
  const price = run.model ? PRICES[run.model] : undefined;
  if (!price || run.input_tokens == null || run.output_tokens == null) return null;
  const perToken = (usdPerMillion: number) => usdPerMillion / 1_000_000;
  return (
    run.input_tokens * perToken(price.input) +
    (run.cache_creation_tokens ?? 0) * perToken(price.input * 1.25) +
    (run.cache_read_tokens ?? 0) * perToken(price.cacheRead) +
    run.output_tokens * perToken(price.output) +
    (run.web_search_requests ?? 0) * WEB_SEARCH_PER_REQUEST
  );
}
