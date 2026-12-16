import { db } from "./db";
import { GENRE_KEYS, SCOPES, type GenreKey, type ScopeKey } from "./genres";

// Collector settings, stored as a single row in `collector_settings` so that the admin
// (manual runs) and GitHub Actions (scheduled runs) share them.

export const MODELS = [
  { key: "claude-opus-5-5", name: "Claude Opus 5.5", note: "最も高品質。1回あたりの費用が最も高い" },
  { key: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", note: "品質と費用のバランス型（Opus の約半額）" },
  { key: "claude-haiku-5-5", name: "Claude Haiku 5.5", note: "最も安価。調査の質は下がる可能性あり" },
] as const;

export type ModelKey = (typeof MODELS)[number]["key"];

export function isModelKey(value: string): value is ModelKey {
  return MODELS.some((m) => m.key === value);
}

export type CollectorSettings = {
  model: ModelKey;
  /** 1回あたりの範囲: max events collected per run. */
  maxEventsPerRun: number;
  /** Max web searches per run. */
  maxSearches: number;
  /** Scheduled runs per day (upper bound; the budget may allow fewer). */
  runsPerDay: number;
  /** Monthly budget in JPY. Takes priority over every other setting. */
  monthlyBudgetJpy: number;
  usdJpyRate: number;
  /** 1回あたりの範囲: years / genres / scopes covered by scheduled runs. */
  fromYear: number;
  /** null = current year. */
  toYear: number | null;
  genres: GenreKey[];
  scopes: ScopeKey[];
  refreshDays: number;
  /** Prompt caching on Claude requests (cuts the cost of re-reading search results). */
  promptCache: boolean;
  /** Claude API credit balance (USD) as read in the Console, and when it was recorded. */
  creditBalanceUsd: number | null;
  creditBalanceAt: string | null;
  /** false when the settings table does not exist yet (defaults are in use). */
  stored: boolean;
};

export const DEFAULT_SETTINGS: CollectorSettings = {
  model: "claude-opus-5-5",
  maxEventsPerRun: 8,
  maxSearches: 8,
  runsPerDay: 4,
  monthlyBudgetJpy: 3000,
  usdJpyRate: 150,
  fromYear: 1946,
  toYear: null,
  genres: [...GENRE_KEYS],
  scopes: SCOPES.map((s) => s.key),
  refreshDays: 30,
  promptCache: true,
  creditBalanceUsd: null,
  creditBalanceAt: null,
  stored: false,
};

type SettingsRow = {
  model: string;
  max_events_per_run: number;
  max_searches: number;
  runs_per_day: number;
  monthly_budget_jpy: number;
  usd_jpy_rate: number | string;
  from_year: number;
  to_year: number | null;
  genres: string[];
  scopes: string[];
  refresh_days: number;
  /** Missing until the column is added (older schema). */
  prompt_cache?: boolean | null;
  credit_balance_usd?: number | string | null;
  credit_balance_at?: string | null;
};

export async function getSettings(): Promise<CollectorSettings> {
  const { data, error } = await db().from("collector_settings").select("*").eq("id", 1).maybeSingle<SettingsRow>();
  if (error || !data) return { ...DEFAULT_SETTINGS };
  const genres = data.genres.filter((g): g is GenreKey => (GENRE_KEYS as string[]).includes(g));
  const scopes = data.scopes.filter((s): s is ScopeKey => s === "domestic" || s === "international");
  return {
    model: isModelKey(data.model) ? data.model : DEFAULT_SETTINGS.model,
    maxEventsPerRun: data.max_events_per_run,
    maxSearches: data.max_searches,
    runsPerDay: data.runs_per_day,
    monthlyBudgetJpy: data.monthly_budget_jpy,
    usdJpyRate: Number(data.usd_jpy_rate),
    fromYear: data.from_year,
    toYear: data.to_year,
    // Empty array in the DB means "all genres".
    genres: genres.length ? genres : [...GENRE_KEYS],
    scopes: scopes.length ? scopes : DEFAULT_SETTINGS.scopes,
    refreshDays: data.refresh_days,
    promptCache: data.prompt_cache ?? DEFAULT_SETTINGS.promptCache,
    creditBalanceUsd: data.credit_balance_usd == null ? null : Number(data.credit_balance_usd),
    creditBalanceAt: data.credit_balance_at ?? null,
    stored: true,
  };
}

type EditableSettings = Omit<CollectorSettings, "stored" | "creditBalanceUsd" | "creditBalanceAt">;

export async function saveSettings(settings: EditableSettings): Promise<void> {
  const row = {
    id: 1,
    model: settings.model,
    max_events_per_run: settings.maxEventsPerRun,
    max_searches: settings.maxSearches,
    runs_per_day: settings.runsPerDay,
    monthly_budget_jpy: settings.monthlyBudgetJpy,
    usd_jpy_rate: settings.usdJpyRate,
    from_year: settings.fromYear,
    to_year: settings.toYear,
    genres: settings.genres.length === GENRE_KEYS.length ? [] : settings.genres,
    scopes: settings.scopes,
    refresh_days: settings.refreshDays,
    prompt_cache: settings.promptCache,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db().from("collector_settings").upsert(row);
  if (error) {
    if (error.message.includes("prompt_cache")) {
      throw new Error(
        "設定の保存に失敗しました: プロンプトキャッシュ用の列がありません。SQL Editor で「alter table collector_settings add column if not exists prompt_cache boolean not null default true;」を実行してください。",
      );
    }
    throw new Error(`設定の保存に失敗しました: ${error.message}`);
  }
}

/** Records the credit balance read in the Claude Console (null clears it). */
export async function saveCreditBalance(usd: number | null): Promise<void> {
  const { error } = await db()
    .from("collector_settings")
    .update({ credit_balance_usd: usd, credit_balance_at: usd == null ? null : new Date().toISOString() })
    .eq("id", 1);
  if (error) {
    if (error.message.includes("credit_balance")) {
      throw new Error(
        "残高の保存に失敗しました: 残高用の列がありません。SQL Editor で最新の supabase/schema.sql の collector_settings の追加列（credit_balance_usd / credit_balance_at）を実行してください。",
      );
    }
    throw new Error(`残高の保存に失敗しました: ${error.message}`);
  }
}
