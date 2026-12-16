import { db, fetchAll, type CollectionRunRow } from "./db";
import { estimateRunCostUSD } from "./pricing";
import type { CollectorSettings, ModelKey } from "./settings";

// Monthly budget enforcement. The budget has priority over every other setting:
// a run is started only when (spent this month + estimated cost of the run) <= budget.

/** Rough cost per run (USD) at 8 searches, used until there are real runs to average. */
const FALLBACK_COST_USD: Record<ModelKey, number> = {
  "claude-opus-5-5": 1.2,
  "claude-sonnet-5-5": 0.6,
  "claude-haiku-5-5": 0.12,
};
/** Safety margin on the estimate, so the budget is not overshot by a single expensive run. */
const ESTIMATE_MARGIN = 1.2;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export type BudgetStatus = {
  budgetUSD: number;
  spentUSD: number;
  remainingUSD: number;
  /** Estimated cost of the next run, including the safety margin. */
  estimatePerRunUSD: number;
  /** Whether the estimate comes from real runs of this model. */
  estimateFromHistory: boolean;
  runsThisMonth: number;
  /** Days left in this month including today (JST). */
  daysLeft: number;
  /** Runs the scheduler may do today: min(runs per day, budget spread over the remaining days). */
  allowedScheduledRunsToday: number;
  /** Runs the remaining budget can pay for in total. */
  affordableRuns: number;
  /** Cost if runs_per_day ran every day for a month. */
  projectedMonthlyUSD: number;
};

/** Start of the current month in JST, as an ISO string (UTC). */
export function monthStartISO(now = new Date()): string {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  const startJst = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), 1);
  return new Date(startJst - JST_OFFSET_MS).toISOString();
}

function daysLeftInMonthJST(now = new Date()): number {
  const jst = new Date(now.getTime() + JST_OFFSET_MS);
  const daysInMonth = new Date(Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth() + 1, 0)).getUTCDate();
  return daysInMonth - jst.getUTCDate() + 1;
}

async function runsThisMonth(): Promise<CollectionRunRow[]> {
  return fetchAll<CollectionRunRow>((from, to) =>
    db().from("collection_runs").select("*").gte("started_at", monthStartISO()).range(from, to),
  );
}

export async function estimateRunUSD(settings: CollectorSettings): Promise<{ usd: number; fromHistory: boolean }> {
  const { data } = await db()
    .from("collection_runs")
    .select("*")
    .eq("model", settings.model)
    .neq("status", "running")
    .not("input_tokens", "is", null)
    .order("started_at", { ascending: false })
    .limit(10);
  const costs = ((data ?? []) as CollectionRunRow[])
    .map(estimateRunCostUSD)
    .filter((c): c is number => c != null && c > 0);
  if (costs.length > 0) {
    const average = costs.reduce((a, b) => a + b, 0) / costs.length;
    return { usd: average * ESTIMATE_MARGIN, fromHistory: true };
  }
  const searchFactor = Math.max(0.4, settings.maxSearches / 8);
  return { usd: FALLBACK_COST_USD[settings.model] * searchFactor * ESTIMATE_MARGIN, fromHistory: false };
}

export async function getBudgetStatus(settings: CollectorSettings): Promise<BudgetStatus> {
  const runs = await runsThisMonth();
  const spentUSD = runs.reduce((sum, run) => sum + (estimateRunCostUSD(run) ?? 0), 0);
  const budgetUSD = settings.monthlyBudgetJpy / settings.usdJpyRate;
  const remainingUSD = Math.max(0, budgetUSD - spentUSD);
  const estimate = await estimateRunUSD(settings);
  const daysLeft = daysLeftInMonthJST();
  const affordableRuns = Math.floor(remainingUSD / estimate.usd);
  // Spread the remaining budget over the remaining days; unspent budget carries over to later days.
  const allowedByBudget = Math.floor(remainingUSD / daysLeft / estimate.usd);
  // Scheduled runs already done today (JST) count against runs_per_day.
  const todayStart = Date.now() - ((Date.now() + JST_OFFSET_MS) % (24 * 60 * 60 * 1000));
  const scheduledToday = runs.filter((r) => r.trigger === "scheduled" && Date.parse(r.started_at) >= todayStart).length;

  return {
    budgetUSD,
    spentUSD,
    remainingUSD,
    estimatePerRunUSD: estimate.usd,
    estimateFromHistory: estimate.fromHistory,
    runsThisMonth: runs.length,
    daysLeft,
    allowedScheduledRunsToday: Math.max(0, Math.min(settings.runsPerDay - scheduledToday, allowedByBudget, affordableRuns)),
    affordableRuns,
    projectedMonthlyUSD: settings.runsPerDay * 30 * estimate.usd,
  };
}

/** Throws when starting one more run would exceed the monthly budget. */
export async function assertBudgetForRun(settings: CollectorSettings): Promise<void> {
  const status = await getBudgetStatus(settings);
  if (status.spentUSD + status.estimatePerRunUSD > status.budgetUSD) {
    const yen = (usd: number) => Math.round(usd * settings.usdJpyRate).toLocaleString();
    throw new BudgetExceededError(
      `今月の予算を超えるため実行しません（使用 約${yen(status.spentUSD)}円 / 予算 ${settings.monthlyBudgetJpy.toLocaleString()}円、次の1回の見込み 約${yen(status.estimatePerRunUSD)}円）。`,
    );
  }
}

export class BudgetExceededError extends Error {}

export type CreditStatus = {
  /** Balance entered from the Console. */
  recordedUSD: number;
  recordedAt: string;
  /** Estimated spend of collection runs since the balance was recorded. */
  spentSinceUSD: number;
  runsSince: number;
  /** recordedUSD - spentSinceUSD (estimate; can go below zero). */
  balanceUSD: number;
};

/**
 * Claude API credit balance. The API has no balance endpoint, so this starts from the balance the
 * user read in the Console and subtracts the estimated cost of the runs made since then.
 * Usage outside this tool (Claude Code, other apps) on the same organization is not included.
 */
export async function getCreditStatus(settings: CollectorSettings): Promise<CreditStatus | null> {
  if (settings.creditBalanceUsd == null || !settings.creditBalanceAt) return null;
  const runs = await fetchAll<CollectionRunRow>((from, to) =>
    db().from("collection_runs").select("*").gte("started_at", settings.creditBalanceAt as string).range(from, to),
  );
  const spentSinceUSD = runs.reduce((sum, run) => sum + (estimateRunCostUSD(run) ?? 0), 0);
  return {
    recordedUSD: settings.creditBalanceUsd,
    recordedAt: settings.creditBalanceAt,
    spentSinceUSD,
    runsSince: runs.length,
    balanceUSD: settings.creditBalanceUsd - spentSinceUSD,
  };
}
