// AI collection from the command line / GitHub Actions.
// Model, search count, range, runs per day and the monthly budget come from the 収集設定 page.
// The monthly budget always wins: no run starts if it would exceed the budget.
//
//   Scheduled (targets and count chosen from the settings and the budget; active 収集指示 first):
//     npm run collect -- --scheduled
//   Manual (explicit targets, still limited by the budget):
//     npm run collect -- --year 1985 [--to-year 1989] [--genre sports,movie | all] [--scope domestic | international | all]

import { parseArgs } from "node:util";
import { BudgetExceededError, getBudgetStatus } from "../lib/budget";
import { collectEvents, describeTarget, type CollectTarget } from "../lib/collector";
import { GENRE_KEYS, isGenreKey, isScopeKey, SCOPES, type GenreKey, type ScopeKey } from "../lib/genres";
import { pickJobTargets } from "../lib/jobs";
import { pickScheduledTargets } from "../lib/schedule";
import { getSettings } from "../lib/settings";

const { values } = parseArgs({
  options: {
    scheduled: { type: "boolean", default: false },
    year: { type: "string" },
    "to-year": { type: "string" },
    genre: { type: "string", default: "all" },
    scope: { type: "string", default: "all" },
  },
});

function parseGenres(raw: string | undefined): GenreKey[] {
  if (!raw || raw === "all") return GENRE_KEYS;
  const keys = raw.split(",").map((s) => s.trim()).filter(Boolean);
  const invalid = keys.filter((k) => !isGenreKey(k));
  if (invalid.length) throw new Error(`不明なジャンル: ${invalid.join(", ")}`);
  return keys as GenreKey[];
}

function parseScopes(raw: string | undefined): ScopeKey[] {
  if (!raw || raw === "all") return SCOPES.map((s) => s.key);
  if (!isScopeKey(raw)) throw new Error(`不明な地域: ${raw}`);
  return [raw];
}

async function main() {
  const settings = await getSettings();
  const budget = await getBudgetStatus(settings);
  const yen = (usd: number) => `${Math.round(usd * settings.usdJpyRate).toLocaleString()}円`;
  console.log(
    `モデル: ${settings.model} / 今月の使用: 約${yen(budget.spentUSD)} / 予算: ${settings.monthlyBudgetJpy.toLocaleString()}円 / 1回の見込み: 約${yen(budget.estimatePerRunUSD)}`,
  );

  let targets: CollectTarget[];
  let trigger: "manual" | "scheduled";

  if (values.scheduled) {
    trigger = "scheduled";
    console.log(
      `今日の実行枠: ${budget.allowedScheduledRunsToday}回（設定 ${settings.runsPerDay}回/日、予算による上限で調整）`,
    );
    // 収集指示 first (oldest job first), then the regular genre sweep with the remaining slots.
    const jobTargets = await pickJobTargets(budget.allowedScheduledRunsToday);
    if (jobTargets.length) console.log(`収集指示: ${jobTargets.length}件`);
    targets = [
      ...jobTargets,
      ...(await pickScheduledTargets(settings, budget.allowedScheduledRunsToday - jobTargets.length)),
    ];
  } else {
    trigger = "manual";
    if (!values.year) throw new Error("--year か --scheduled を指定してください。");
    const fromYear = Number(values.year);
    const toYear = values["to-year"] ? Number(values["to-year"]) : fromYear;
    const genres = parseGenres(values.genre);
    const scopes = parseScopes(values.scope);
    targets = [];
    // Newest year first, going back in time.
    for (let year = toYear; year >= fromYear; year--) {
      for (const genre of genres) for (const scope of scopes) targets.push({ year, genre, scope });
    }
  }

  console.log(`収集対象: ${targets.length}件`);
  let failures = 0;
  for (const target of targets) {
    const label = describeTarget(target);
    try {
      const result = await collectEvents(target, trigger, settings);
      console.log(`✓ ${label}: 追加 ${result.inserted}件 / スキップ ${result.skipped}件`);
      for (const reason of result.skippedReasons) console.log(`    - ${reason}`);
    } catch (error) {
      if (error instanceof BudgetExceededError) {
        console.log(`■ ${error.message} 残りの${targets.length - targets.indexOf(target)}件は実行しません。`);
        break;
      }
      failures++;
      console.error(`✗ ${label}: ${error instanceof Error ? error.message : error}`);
    }
  }
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
