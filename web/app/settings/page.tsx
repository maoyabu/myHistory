import { saveCollectorSettings, saveCreditBalanceAction } from "../actions";
import { getBudgetStatus, getCreditStatus } from "@/lib/budget";
import { GENRES, SCOPES } from "@/lib/genres";
import { getSettings, MODELS } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const { message, error } = await searchParams;
  const settings = await getSettings();
  const budget = await getBudgetStatus(settings);
  const credit = await getCreditStatus(settings);
  const yen = (usd: number) => `${Math.round(usd * settings.usdJpyRate).toLocaleString()}円`;
  const currentYear = new Date().getFullYear();
  const overBudget = budget.projectedMonthlyUSD > budget.budgetUSD;
  const budgetRunsPerDay = Math.floor(budget.budgetUSD / 30 / budget.estimatePerRunUSD);

  return (
    <>
      <h1>収集設定</h1>
      {message === "saved" && <div className="notice">設定を保存しました。次の収集から反映されます。</div>}
      {message === "credit" && <div className="notice">Claude API の残高を登録しました。</div>}
      {error && <div className="notice error">{error}</div>}
      {!settings.stored && (
        <div className="notice error">
          設定テーブルがまだありません。Supabase の SQL Editor で最新の <code>supabase/schema.sql</code> を実行してから保存してください（今は初期値で動いています）。
        </div>
      )}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>今月の予算状況</h2>
        <div className="stats" style={{ flexWrap: "wrap" }}>
          <span>予算: <strong>{settings.monthlyBudgetJpy.toLocaleString()}円</strong></span>
          <span>使用: <strong>約{yen(budget.spentUSD)}</strong>（{budget.runsThisMonth}回）</span>
          <span>残り: <strong>約{yen(budget.remainingUSD)}</strong>（月末まで{budget.daysLeft}日）</span>
          <span>
            1回の見込み: <strong>約{yen(budget.estimatePerRunUSD)}</strong>
            <span className="muted">（{budget.estimateFromHistory ? "このモデルの直近の実績×1.2" : "実績がないため概算"}）</span>
          </span>
        </div>
        <div className="stats" style={{ flexWrap: "wrap" }}>
          <span>残り予算で実行できる回数: <strong>約{budget.affordableRuns}回</strong></span>
          <span>今日の定期収集の実行枠: <strong>{budget.allowedScheduledRunsToday}回</strong></span>
        </div>
        {overBudget ? (
          <div className="notice error" style={{ marginBottom: 0 }}>
            「1日あたりの回数」（{settings.runsPerDay}回）を毎日続けると月 約{yen(budget.projectedMonthlyUSD)} になり、予算を超えます。
            予算が優先されるため、実際には1日 約{budgetRunsPerDay}回程度に抑えて実行されます。
          </div>
        ) : (
          <p className="muted" style={{ marginBottom: 0 }}>
            「1日あたりの回数」を毎日続けた場合の月額: 約{yen(budget.projectedMonthlyUSD)}（予算内）
          </p>
        )}
      </div>

      <form action={saveCreditBalanceAction} className="card" id="credit">
        <h2 style={{ marginTop: 0 }}>Claude API の残高</h2>
        {credit ? (
          <div className="stats" style={{ flexWrap: "wrap" }}>
            <span>現在の残高（推定）: <strong>約${credit.balanceUSD.toFixed(2)}</strong>（約{yen(credit.balanceUSD)}）</span>
            <span className="muted">
              {new Date(credit.recordedAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })} に登録した ${credit.recordedUSD.toFixed(2)}
              − その後の収集 {credit.runsSince}回分 約${credit.spentSinceUSD.toFixed(2)}
            </span>
          </div>
        ) : (
          <p className="muted" style={{ marginTop: 0 }}>まだ登録されていません。</p>
        )}
        <p className="muted">
          Claude API には残高を取得する仕組みがないため、Claude Console の <strong>Billing</strong> に表示されている残高（Credit balance）をここに入力してください。
          以降は収集のたびに推定費用を差し引いて、画面右上に表示します。チャージしたときや、ずれてきたときは入力し直してください。
          Claude Code など、この管理画面以外で同じ組織の API を使った分は差し引かれません。
        </p>
        <div className="row">
          <label className="field">
            <span>Console の残高（ドル、空欄で登録解除）</span>
            <input type="number" name="creditBalanceUsd" min={0} step="0.01" defaultValue={credit ? credit.balanceUSD.toFixed(2) : ""} style={{ width: 140 }} />
          </label>
          <button type="submit">今の残高として登録</button>
        </div>
      </form>

      <form action={saveCollectorSettings} className="card">
        <h2 style={{ marginTop: 0 }}>5）予算（最優先）</h2>
        <p className="muted" style={{ marginTop: 0 }}>
          手動・定期のどちらの収集も、実行前に「今月の使用額＋次の1回の見込み額」が予算を超えないか確認し、超える場合は実行しません。
          定期収集は残り予算を月末までの日数で割った範囲で回数を決めるため、使わなかった分は翌日以降に回ります。
        </p>
        <div className="row">
          <label className="field">
            <span>月額予算（円）</span>
            <input type="number" name="monthlyBudgetJpy" required min={0} step={100} defaultValue={settings.monthlyBudgetJpy} style={{ width: 140 }} />
          </label>
          <label className="field">
            <span>為替レート（円/ドル）</span>
            <input type="number" name="usdJpyRate" required min={1} step="0.1" defaultValue={settings.usdJpyRate} style={{ width: 110 }} />
          </label>
        </div>
        <p className="muted">
          ※ 使用額はトークン数からの推定です。実際の請求は Claude Console の Usage で確認できます。念のため Console の Limits でも月の上限を設定しておくと安心です。
        </p>

        <h2>1）モデル</h2>
        <div className="checks" style={{ flexDirection: "column", gap: 8 }}>
          {MODELS.map((m) => (
            <label key={m.key}>
              <input type="radio" name="model" value={m.key} defaultChecked={settings.model === m.key} />
              <strong>{m.name}</strong> <code>{m.key}</code> <span className="muted">— {m.note}</span>
            </label>
          ))}
        </div>

        <h2>2）1回あたりの範囲</h2>
        <div className="row">
          <label className="field">
            <span>1回で集める出来事の最大件数</span>
            <input type="number" name="maxEventsPerRun" required min={1} max={20} defaultValue={settings.maxEventsPerRun} style={{ width: 100 }} />
          </label>
        </div>
        <p className="muted">定期収集が対象にする範囲（1回 = 下の範囲の中の「1つの年 × 1つのジャンル × 国内または海外」）。新しい年から古い年へさかのぼって順に収集します。</p>
        <div className="row">
          <label className="field">
            <span>開始年</span>
            <input type="number" name="fromYear" required min={1800} max={currentYear} defaultValue={settings.fromYear} style={{ width: 100 }} />
          </label>
          <label className="field">
            <span>終了年（空欄 = 今年）</span>
            <input type="number" name="toYear" min={1800} max={currentYear} defaultValue={settings.toYear ?? ""} style={{ width: 100 }} />
          </label>
          <label className="field">
            <span>今年分の更新間隔（日）</span>
            <input type="number" name="refreshDays" required min={1} max={365} defaultValue={settings.refreshDays} style={{ width: 100 }} />
          </label>
          <div className="field">
            <span>地域</span>
            <div className="checks">
              {SCOPES.map((s) => (
                <label key={s.key}>
                  <input type="checkbox" name="scopes" value={s.key} defaultChecked={settings.scopes.includes(s.key)} />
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
                <input type="checkbox" name="genres" value={g.key} defaultChecked={settings.genres.includes(g.key)} />
                {g.name}
              </label>
            ))}
          </div>
        </div>

        <h2>3）1日あたりの回数</h2>
        <div className="row">
          <label className="field">
            <span>定期収集の1日あたりの最大回数（0 = 定期収集を止める）</span>
            <input type="number" name="runsPerDay" required min={0} max={100} defaultValue={settings.runsPerDay} style={{ width: 100 }} />
          </label>
        </div>

        <h2>4）検索回数</h2>
        <div className="row">
          <label className="field">
            <span>1回の収集で行う Web 検索の最大回数</span>
            <input type="number" name="maxSearches" required min={1} max={20} defaultValue={settings.maxSearches} style={{ width: 100 }} />
          </label>
        </div>
        <p className="muted">検索を増やすと調べる範囲は広がりますが、検索結果を読み直す分の入力トークンが増え、費用は検索回数以上に増えます。</p>

        <h2>プロンプトキャッシュ</h2>
        <div className="checks">
          <label>
            <input type="checkbox" name="promptCache" defaultChecked={settings.promptCache} />
            プロンプトキャッシュを使う（おすすめ: ON）
          </label>
        </div>
        <p className="muted">
          ON にすると、収集中に何度も読み直す検索結果がキャッシュされ、その分の入力料金が約1/10になります（初回の書き込みだけ1.25倍）。
          通常は ON のほうが安くなります。OFF は、費用の比較や不具合の切り分けをしたいとき向けです。
        </p>

        <div style={{ marginTop: 16 }}>
          <button type="submit" className="primary">保存</button>
        </div>
      </form>
    </>
  );
}
