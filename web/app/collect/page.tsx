import { startCollect } from "../actions";
import Link from "next/link";
import { getBudgetStatus } from "@/lib/budget";
import { db, type CollectionRunRow } from "@/lib/db";
import { GENRES, genreName, SCOPES, scopeName } from "@/lib/genres";
import { actionsUrl, canDispatch } from "@/lib/github";
import { estimateRunCostUSD } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
// Inline collection (without GitHub Actions) can take several minutes. Running locally has no limit;
// on Vercel prefer GitHub Actions (GITHUB_DISPATCH_TOKEN).
export const maxDuration = 300;

export default async function CollectPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const { message, error } = await searchParams;
  const { data } = await db()
    .from("collection_runs")
    .select("*")
    .order("started_at", { ascending: false })
    .limit(50);
  const runs = (data ?? []) as CollectionRunRow[];
  const thisYear = new Date().getFullYear();
  const dispatch = canDispatch();
  const settings = await getSettings();
  const budget = await getBudgetStatus(settings);
  const yen = (usd: number) => `${Math.round(usd * settings.usdJpyRate).toLocaleString()}円`;
  /** "$1.16（約174円）" */
  const formatCost = (usd: number | null) => (usd == null ? "-" : `$${usd.toFixed(2)}（約${yen(usd)}）`);

  return (
    <>
      <h1>AI収集</h1>
      {message && <div className="notice" style={{ whiteSpace: "pre-wrap" }}>{message}</div>}
      {error && <div className="notice error">{error}</div>}

      <div className={budget.affordableRuns < 1 ? "notice error" : "notice"}>
        今月の予算 {settings.monthlyBudgetJpy.toLocaleString()}円 ・ 使用 約{yen(budget.spentUSD)} ・ 残り 約{yen(budget.remainingUSD)}
        （1回 約{yen(budget.estimatePerRunUSD)}、あと約{budget.affordableRuns}回）・ モデル <code>{settings.model}</code> ・ 検索 最大{settings.maxSearches}回 ・{" "}
        <Link href="/settings">収集設定を変更</Link>
      </div>

      <form action={startCollect} className="card">
        <p className="muted" style={{ marginTop: 0 }}>
          指定した年・ジャンル・地域ごとに、AI がWebを検索して出来事を集め、「下書き」として登録します。予算を超える分は実行されません。
          {dispatch ? (
            <> 実行は GitHub Actions で行います（<a href={actionsUrl()} target="_blank" rel="noreferrer">進捗を見る</a>）。</>
          ) : (
            <> GitHub Actions 未設定のため、このサーバー上で実行します（1回10件まで）。</>
          )}
          1件（年×ジャンル×地域）あたり数十秒〜数分かかり、API料金が発生します。
        </p>
        <div className="row">
          <label className="field">
            <span>開始年</span>
            <input type="number" name="fromYear" required defaultValue={thisYear} min={1800} max={2100} style={{ width: 100 }} />
          </label>
          <label className="field">
            <span>終了年</span>
            <input type="number" name="toYear" defaultValue={thisYear} min={1800} max={2100} style={{ width: 100 }} />
          </label>
          <div className="field">
            <span>地域</span>
            <div className="checks">
              {SCOPES.map((s) => (
                <label key={s.key}>
                  <input type="checkbox" name="scopes" value={s.key} defaultChecked />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="field" style={{ marginTop: 12 }}>
          <span>ジャンル</span>
          <div className="checks">
            {GENRES.map((g) => (
              <label key={g.key} title={g.hint}>
                <input type="checkbox" name="genres" value={g.key} defaultChecked={g.key === "top"} />
                {g.name}
              </label>
            ))}
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <button type="submit" className="primary">収集を開始</button>
        </div>
      </form>

      <h2>最近の収集履歴</h2>
      <table>
        <thead>
          <tr>
            <th>開始</th>
            <th>対象</th>
            <th>種別</th>
            <th>結果</th>
            <th>追加</th>
            <th>スキップ</th>
            <th>検索</th>
            <th>トークン(入/キャッシュ読/出)</th>
            <th>推定費用</th>
            <th>メモ</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.id}>
              <td>{new Date(run.started_at).toLocaleString("ja-JP")}</td>
              <td>
                {run.year}年 {scopeName(run.scope)} {genreName(run.genre)}
              </td>
              <td>{run.trigger === "scheduled" ? "定期" : "手動"}</td>
              <td>{run.status === "succeeded" ? "成功" : run.status === "failed" ? "失敗" : "実行中"}</td>
              <td>{run.inserted_count}</td>
              <td>{run.skipped_count}</td>
              <td>{run.web_search_requests ?? "-"}</td>
              <td>
                {run.input_tokens == null
                  ? "-"
                  : (run.input_tokens + (run.cache_creation_tokens ?? 0)).toLocaleString()}{" "}
                / {run.cache_read_tokens?.toLocaleString() ?? "-"} / {run.output_tokens?.toLocaleString() ?? "-"}
              </td>
              <td>{formatCost(estimateRunCostUSD(run))}</td>
              <td className="tags" style={{ whiteSpace: "pre-wrap", maxWidth: 360 }}>{run.error}</td>
            </tr>
          ))}
          {runs.length === 0 && (
            <tr>
              <td colSpan={10} className="muted">まだ収集していません。</td>
            </tr>
          )}
        </tbody>
      </table>
    </>
  );
}
