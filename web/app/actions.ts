"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { BudgetExceededError, getBudgetStatus } from "@/lib/budget";
import { collectEvents, describeTarget, type CollectTarget } from "@/lib/collector";
import { db } from "@/lib/db";
import { GENRE_KEYS, isGenreKey, isScopeKey, isStatusKey, SCOPES, type GenreKey, type ScopeKey } from "@/lib/genres";
import { canDispatch, dispatchWorkflow } from "@/lib/github";
import { getSettings, isModelKey, saveCreditBalance, saveSettings } from "@/lib/settings";

const COLLECT_WORKFLOW = "collect-world-events.yml";
const PUBLISH_WORKFLOW = "publish-world-events.yml";
/** Max targets run inside the web server (without GitHub Actions). */
const INLINE_COLLECT_LIMIT = 10;

function splitList(raw: FormDataEntryValue | null, separator: RegExp): string[] {
  return String(raw ?? "")
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);
}

function optionalInt(raw: FormDataEntryValue | null): number | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

function safeReturnTo(raw: FormDataEntryValue | null): string {
  const value = String(raw ?? "/");
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

// ---- Automatic publishing ----

/** True if any of the given events is currently published. */
async function anyPublished(ids: string[]): Promise<boolean> {
  if (ids.length === 0) return false;
  const { count } = await db()
    .from("world_events")
    .select("id", { count: "exact", head: true })
    .in("id", ids)
    .eq("status", "published");
  return (count ?? 0) > 0;
}

/**
 * Re-publishes the stock to the app when the published content changed. Needs GITHUB_DISPATCH_TOKEN;
 * without it the daily scheduled publish picks the change up. The publish workflow cancels an
 * in-progress run, so rapid successive edits end in one upload of the latest state.
 */
async function autoPublish(): Promise<void> {
  if (!canDispatch()) return;
  try {
    await dispatchWorkflow(PUBLISH_WORKFLOW, {});
  } catch (error) {
    // Editing must not fail because GitHub is unreachable; the daily publish catches up.
    console.error("自動配信の起動に失敗しました:", error);
  }
}

// ---- Event editing ----

export async function saveEvent(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const year = Number(formData.get("year"));
  const scope = String(formData.get("scope"));
  const status = String(formData.get("status") ?? "draft");
  const genres = formData.getAll("genres").map(String).filter(isGenreKey);
  const title = String(formData.get("title") ?? "").trim();
  const month = optionalInt(formData.get("month"));

  if (!Number.isInteger(year) || !title || !isScopeKey(scope) || !isStatusKey(status) || genres.length === 0) {
    throw new Error("年・タイトル・地域・ジャンル（1つ以上）・状態は必須です。");
  }

  const comma = /[,、\n]/;
  const record = {
    year,
    month,
    day: month ? optionalInt(formData.get("day")) : null,
    scope,
    genres,
    title,
    summary: String(formData.get("summary") ?? "").trim(),
    source_urls: splitList(formData.get("source_urls"), /\s+/),
    people: splitList(formData.get("people"), comma),
    regions: splitList(formData.get("regions"), comma),
    countries: splitList(formData.get("countries"), comma),
    cities: splitList(formData.get("cities"), comma),
    keywords: splitList(formData.get("keywords"), comma),
    status,
    reviewed_at: status === "draft" ? null : new Date().toISOString(),
  };

  const wasPublished = id ? await anyPublished([id]) : false;
  const { error } = id
    ? await db().from("world_events").update(record).eq("id", id)
    : await db().from("world_events").insert({ ...record, origin: "manual" });
  if (error) throw new Error(error.message);
  if (wasPublished || status === "published") await autoPublish();

  revalidatePath("/");
  redirect(safeReturnTo(formData.get("returnTo")));
}

export async function deleteEvent(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const wasPublished = await anyPublished([id]);
  const { error } = await db().from("world_events").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if (wasPublished) await autoPublish();
  revalidatePath("/");
  redirect(safeReturnTo(formData.get("returnTo")));
}

/** Bulk action from the list: status change ("published" / "hidden" / "draft") or "delete". */
export async function bulkAction(formData: FormData) {
  const ids = formData.getAll("ids").map(String).filter(Boolean);
  const action = String(formData.get("bulk") ?? "");
  if (ids.length > 0) {
    const wasPublished = await anyPublished(ids);
    if (action === "delete") {
      const { error } = await db().from("world_events").delete().in("id", ids);
      if (error) throw new Error(error.message);
    } else if (isStatusKey(action)) {
      const { error } = await db()
        .from("world_events")
        .update({ status: action, reviewed_at: action === "draft" ? null : new Date().toISOString() })
        .in("id", ids);
      if (error) throw new Error(error.message);
    }
    if (wasPublished || action === "published") await autoPublish();
  }
  revalidatePath("/");
  redirect(safeReturnTo(formData.get("returnTo")));
}

// ---- AI collection ----

export async function startCollect(formData: FormData) {
  const fromYear = Number(formData.get("fromYear"));
  const toYear = Number(formData.get("toYear") || fromYear);
  const genres = formData.getAll("genres").map(String).filter(isGenreKey) as GenreKey[];
  const scopes = formData.getAll("scopes").map(String).filter(isScopeKey) as ScopeKey[];

  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || toYear < fromYear) {
    redirect(`/collect?error=${encodeURIComponent("年の指定が不正です。")}`);
  }
  if (genres.length === 0 || scopes.length === 0) {
    redirect(`/collect?error=${encodeURIComponent("ジャンルと地域を1つ以上選んでください。")}`);
  }

  const targets: CollectTarget[] = [];
  // Newest year first, going back in time.
  for (let year = toYear; year >= fromYear; year--) {
    for (const genre of genres) for (const scope of scopes) targets.push({ year, genre, scope });
  }

  // The monthly budget has priority: refuse up front when it cannot pay for even one run,
  // and tell how many of the requested runs it can pay for. Each run is checked again before it starts.
  const settings = await getSettings();
  const budget = await getBudgetStatus(settings);
  if (budget.affordableRuns < 1) {
    redirect(`/collect?error=${encodeURIComponent("今月の予算の残りでは収集できません。収集設定で予算を見直してください。")}`);
  }
  const budgetNote =
    budget.affordableRuns < targets.length
      ? `\n※ 予算の残りで実行できるのは約${budget.affordableRuns}件です。超える分は実行されません。`
      : "";

  if (canDispatch()) {
    await dispatchWorkflow(COLLECT_WORKFLOW, {
      year: String(fromYear),
      to_year: String(toYear),
      genre: genres.length === GENRE_KEYS.length ? "all" : genres.join(","),
      scope: scopes.length === SCOPES.length ? "all" : scopes[0],
    });
    redirect(`/collect?message=${encodeURIComponent(`GitHub Actions で ${targets.length}件の収集を開始しました。完了まで数分〜数十分かかります。${budgetNote}`)}`);
  }

  if (targets.length > INLINE_COLLECT_LIMIT) {
    redirect(
      `/collect?error=${encodeURIComponent(
        `GitHub Actions 未設定のため、一度に収集できるのは${INLINE_COLLECT_LIMIT}件までです（指定: ${targets.length}件）。`,
      )}`,
    );
  }

  const lines: string[] = [];
  for (const target of targets) {
    try {
      const result = await collectEvents(target, "manual", settings);
      lines.push(`${describeTarget(target)}: 追加${result.inserted}件 / スキップ${result.skipped}件`);
    } catch (error) {
      if (error instanceof BudgetExceededError) {
        lines.push(`${describeTarget(target)} 以降: ${error.message}`);
        break;
      }
      lines.push(`${describeTarget(target)}: 失敗 ${error instanceof Error ? error.message : error}`);
    }
  }
  revalidatePath("/");
  revalidatePath("/collect");
  redirect(`/collect?message=${encodeURIComponent(lines.join("\n"))}`);
}

// ---- Collector settings ----

function intInRange(raw: FormDataEntryValue | null, min: number, max: number, label: string): number {
  const n = Number(String(raw ?? "").trim());
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${label}は${min}〜${max}の整数で入力してください。`);
  return n;
}

export async function saveCollectorSettings(formData: FormData) {
  let message: string;
  try {
    const model = String(formData.get("model"));
    if (!isModelKey(model)) throw new Error("モデルを選択してください。");
    const currentYear = new Date().getFullYear();
    const fromYear = intInRange(formData.get("fromYear"), 1800, currentYear, "開始年");
    const toYearRaw = String(formData.get("toYear") ?? "").trim();
    const toYear = toYearRaw ? intInRange(toYearRaw, fromYear, currentYear, "終了年") : null;
    const genres = formData.getAll("genres").map(String).filter(isGenreKey) as GenreKey[];
    const scopes = formData.getAll("scopes").map(String).filter(isScopeKey) as ScopeKey[];
    if (genres.length === 0) throw new Error("ジャンルを1つ以上選んでください。");
    if (scopes.length === 0) throw new Error("地域を1つ以上選んでください。");
    const rate = Number(String(formData.get("usdJpyRate") ?? "").trim());
    if (!(rate > 0)) throw new Error("為替レートを入力してください。");

    await saveSettings({
      model,
      maxEventsPerRun: intInRange(formData.get("maxEventsPerRun"), 1, 20, "1回の最大件数"),
      maxSearches: intInRange(formData.get("maxSearches"), 1, 20, "検索回数"),
      runsPerDay: intInRange(formData.get("runsPerDay"), 0, 100, "1日あたりの回数"),
      monthlyBudgetJpy: intInRange(formData.get("monthlyBudgetJpy"), 0, 10_000_000, "月額予算"),
      usdJpyRate: rate,
      fromYear,
      toYear,
      genres,
      scopes,
      refreshDays: intInRange(formData.get("refreshDays"), 1, 365, "今年分の更新間隔"),
      promptCache: formData.get("promptCache") === "on",
    });
    message = "saved";
  } catch (error) {
    redirect(`/settings?error=${encodeURIComponent(error instanceof Error ? error.message : String(error))}`);
  }
  revalidatePath("/settings");
  revalidatePath("/collect");
  redirect(`/settings?message=${message}`);
}

/** Records the Claude API credit balance read in the Console (blank clears it). */
export async function saveCreditBalanceAction(formData: FormData) {
  try {
    const raw = String(formData.get("creditBalanceUsd") ?? "").trim().replace(/[$,]/g, "");
    const usd = raw === "" ? null : Number(raw);
    if (usd != null && !(Number.isFinite(usd) && usd >= 0)) throw new Error("残高はドルの数値で入力してください。");
    await saveCreditBalance(usd);
  } catch (error) {
    redirect(`/settings?error=${encodeURIComponent(error instanceof Error ? error.message : String(error))}`);
  }
  revalidatePath("/", "layout");
  redirect("/settings?message=credit");
}

// ---- Publishing ----

export async function startPublish() {
  if (!canDispatch()) {
    redirect(`/publish?error=${encodeURIComponent("GITHUB_DISPATCH_TOKEN が未設定です。GitHub の Actions タブから「Publish world events」を手動実行してください。")}`);
  }
  await dispatchWorkflow(PUBLISH_WORKFLOW, {});
  redirect(`/publish?message=${encodeURIComponent("配信を開始しました。1〜2分でアプリから取得できるようになります。")}`);
}
