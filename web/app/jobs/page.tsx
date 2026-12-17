import { createJob, deleteJob, runJobOnce, saveJobEdit, setJobStatus } from "../actions";
import { RunOnceButton } from "./RunOnceButton";
import { GENRES, SCOPES, scopeName } from "@/lib/genres";
import {
  estimateJob,
  getJob,
  getJobProgress,
  JOB_STATUS_NAMES,
  jobUnits,
  listJobs,
  parseJobInput,
  runningJobIds,
  type CollectionJob,
  type JobEstimate,
  type JobInput,
} from "@/lib/jobs";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
// "今すぐ1回実行" runs one collection inside the web server.
export const maxDuration = 300;

type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

/** "約3日" / "約2か月" / "約1.5年" */
function formatDays(days: number | null): string {
  if (days == null) return "実行できません（1日あたりの回数が0、または予算不足）";
  if (days <= 1) return "約1日（次回の定期収集で完了）";
  if (days < 60) return `約${days}日`;
  if (days < 730) return `約${Math.round(days / 30)}か月（${days}日）`;
  return `約${(days / 365).toFixed(1)}年（${days}日）`;
}

function finishDate(days: number | null): string {
  if (days == null) return "";
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return `（${date.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric" })}ごろ完了）`;
}

export default async function JobsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const message = one(params.message);
  const error = one(params.error);
  const settings = await getSettings();
  const yen = (usd: number) => `${Math.round(usd * settings.usdJpyRate).toLocaleString()}円`;
  const currentYear = new Date().getFullYear();

  // Estimate preview (the form is submitted with GET first; nothing is saved yet).
  // 編集 (?edit=id) changes a job; コピーして新規 (?copy=id) starts a new form from a job's values.
  const editJob = one(params.edit) ? await getJob(one(params.edit)) : null;
  const copyJob = !editJob && one(params.copy) ? await getJob(one(params.copy)) : null;
  const sourceJob = editJob ?? copyJob;

  let preview: { input: JobInput; estimate: JobEstimate; alreadyDone: number } | null = null;
  let previewError = "";
  if (one(params.preview)) {
    try {
      const input = parseJobInput({
        title: one(params.title),
        instruction: one(params.instruction),
        fromYear: one(params.fromYear),
        toYear: one(params.toYear),
        scopes: many(params.scopes),
        genres: many(params.genres),
        maxEvents: one(params.maxEvents),
      });
      if (editJob) {
        // Years already collected for this job are kept; only the rest is estimated.
        const p = (await getJobProgress([{ ...editJob, ...input }])).get(editJob.id);
        const remaining = p?.remaining.length ?? jobUnits(input).length;
        preview = {
          input,
          estimate: await estimateJob(settings, remaining, { excludeJobId: editJob.id, createdBefore: editJob.created_at }),
          alreadyDone: (p?.totalUnits ?? 0) - remaining,
        };
      } else {
        preview = { input, estimate: await estimateJob(settings, jobUnits(input).length), alreadyDone: 0 };
      }
    } catch (e) {
      previewError = e instanceof Error ? e.message : String(e);
    }
  }

  let jobs: CollectionJob[] = [];
  let tableMissing = false;
  try {
    jobs = await listJobs();
  } catch {
    tableMissing = true;
  }
  const progress = await getJobProgress(jobs);
  const running = await runningJobIds(jobs.filter((j) => j.status !== "completed").map((j) => j.id));
  const estimates = new Map<string, JobEstimate>();
  for (const job of jobs.filter((j) => j.status === "active")) {
    const remaining = progress.get(job.id)?.remaining.length ?? 0;
    estimates.set(job.id, await estimateJob(settings, remaining, { excludeJobId: job.id, createdBefore: job.created_at }));
  }

  const form = one(params.preview) || !sourceJob
    ? {
        title: one(params.title),
        instruction: one(params.instruction),
        fromYear: one(params.fromYear) || "1960",
        toYear: one(params.toYear) || String(currentYear),
        scopes: one(params.preview) ? many(params.scopes) : ["domestic"],
        genres: many(params.genres),
        maxEvents: one(params.maxEvents) || "10",
      }
    : {
        title: copyJob ? `${sourceJob.title}（コピー）` : sourceJob.title,
        instruction: sourceJob.instruction,
        fromYear: String(sourceJob.from_year),
        toYear: String(sourceJob.to_year),
        scopes: sourceJob.scopes as string[],
        genres: sourceJob.genres as string[],
        maxEvents: String(sourceJob.max_events_per_year),
      };

  return (
    <>
      <h1>収集指示</h1>
      {message && <div className="notice" style={{ whiteSpace: "pre-wrap" }}>{message}</div>}
      {error && <div className="notice error" style={{ whiteSpace: "pre-wrap" }}>{error}</div>}
      {tableMissing && (
        <div className="notice error">
          収集指示のテーブルがまだありません。Supabase の SQL Editor で最新の <code>supabase/schema.sql</code>（末尾の「収集指示」の部分）を実行してください。
        </div>
      )}
      <p className="muted">
        ジャンルの代わりに、指示文で集める内容を決められます（例: 「その年のオリコン年間シングルランキング上位10曲」）。
        指示は「1年 × 国内/海外」ごとに1回ずつ、毎日の定期収集の中で<strong>新しい年から順に</strong>、完了するまで実行されます。
        実行中の指示は通常のジャンル別の収集より優先され、月額予算は常に守られます。
      </p>

      <form method="get" className="card" id="form" action="/jobs#preview">
        <input type="hidden" name="preview" value="1" />
        {editJob && <input type="hidden" name="edit" value={editJob.id} />}
        <h2 style={{ marginTop: 0 }}>
          {editJob ? `指示を編集: ${editJob.title}` : copyJob ? `新しい指示（「${copyJob.title}」からコピー）` : "新しい指示"}
          {sourceJob && (
            <a href="/jobs" style={{ fontSize: 14, fontWeight: "normal", marginLeft: 12 }}>やめる</a>
          )}
        </h2>
        {editJob && (
          <p className="muted" style={{ marginTop: 0 }}>
            収集済みの年はそのまま残り、もう一度は収集しません。範囲を広げると、増えた年が新しい順に追加で実行されます。
            指示文を変えた場合も、変更後の内容が使われるのはこれから収集する年だけです。
          </p>
        )}
        <label className="field">
          <span>指示文（何を集めるか）</span>
          <textarea
            name="instruction"
            required
            rows={3}
            defaultValue={form.instruction}
            placeholder="例: その年の日本の音楽で、年間ヒットチャート（オリコン年間シングルランキングなど）のトップ10に入った曲。1曲を1件とし、順位・歌手名・曲名を含める。"
            style={{ width: "100%" }}
          />
        </label>
        <div className="row" style={{ marginTop: 12 }}>
          <label className="field">
            <span>開始年</span>
            <input type="number" name="fromYear" required min={1800} max={currentYear} defaultValue={form.fromYear} style={{ width: 100 }} />
          </label>
          <label className="field">
            <span>終了年</span>
            <input type="number" name="toYear" required min={1800} max={currentYear} defaultValue={form.toYear} style={{ width: 100 }} />
          </label>
          <label className="field">
            <span>1年あたりの最大件数</span>
            <input type="number" name="maxEvents" required min={1} max={20} defaultValue={form.maxEvents} style={{ width: 100 }} />
          </label>
          <div className="field">
            <span>地域（両方選ぶと1年に2回）</span>
            <div className="checks">
              {SCOPES.map((s) => (
                <label key={s.key}>
                  <input type="checkbox" name="scopes" value={s.key} defaultChecked={form.scopes.includes(s.key)} />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
          <label className="field">
            <span>名前（空欄なら指示文の先頭）</span>
            <input type="text" name="title" defaultValue={form.title} placeholder="例: 邦楽 年間トップ10" style={{ width: 220 }} />
          </label>
        </div>
        <div className="field" style={{ marginTop: 12 }}>
          <span>集めた出来事に付けるジャンル（アプリの絞り込みで使います）</span>
          <div className="checks">
            {GENRES.map((g) => (
              <label key={g.key} title={g.hint}>
                <input type="checkbox" name="genres" value={g.key} defaultChecked={form.genres.includes(g.key)} />
                {g.name}
              </label>
            ))}
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <button type="submit" className="primary">見積もる</button>
          <span className="muted" style={{ marginLeft: 12 }}>まだ登録・実行はされません。</span>
        </div>
      </form>

      {previewError && <div className="notice error">{previewError}</div>}

      {preview && (
        <form action={editJob ? saveJobEdit : createJob} className="card" id="preview" style={{ borderColor: "var(--accent)" }}>
          {editJob && <input type="hidden" name="id" value={editJob.id} />}
          <h2 style={{ marginTop: 0 }}>{editJob ? "変更後の見積もり" : "見積もり"}: {preview.input.title}</h2>
          <p style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>{preview.input.instruction}</p>
          <div className="stats" style={{ flexWrap: "wrap" }}>
            <span>
              範囲: <strong>{preview.input.from_year}〜{preview.input.to_year}年</strong>（{preview.input.scopes.map(scopeName).join("・")}）
            </span>
            <span>
              {editJob ? "残りの収集回数" : "収集回数"}: <strong>{preview.estimate.units}回</strong>
              {preview.alreadyDone > 0 && <span className="muted">（収集済み {preview.alreadyDone}回はそのまま）</span>}
            </span>
            <span>
              費用の見込み: <strong>約{yen(preview.estimate.costUSD)}</strong>
              <span className="muted">（1回 約{yen(preview.estimate.perRunUSD)}・月額予算の{Math.round(preview.estimate.budgetShare * 100)}%）</span>
            </span>
          </div>
          <div className="stats" style={{ flexWrap: "wrap" }}>
            <span>
              完了までの日数: <strong>{formatDays(preview.estimate.days)}</strong> {finishDate(preview.estimate.days)}
            </span>
            <span className="muted">
              1日 {preview.estimate.runsPerDay}回のペース（「1日あたりの回数」{settings.runsPerDay}回と、予算 {settings.monthlyBudgetJpy.toLocaleString()}円/月 の小さいほう）
              {preview.estimate.queuedBefore > 0 && `・先に登録された指示の残り ${preview.estimate.queuedBefore}回 のあとに実行`}
            </span>
          </div>
          <p className="muted">
            早く終わらせたい場合は「収集設定」で1日あたりの回数や予算を増やすか、モデルを安いものに変えてください（見積もりは今の設定と直近の実績から計算しています）。
          </p>
          <input type="hidden" name="title" value={preview.input.title} />
          <input type="hidden" name="instruction" value={preview.input.instruction} />
          <input type="hidden" name="fromYear" value={preview.input.from_year} />
          <input type="hidden" name="toYear" value={preview.input.to_year} />
          <input type="hidden" name="maxEvents" value={preview.input.max_events_per_year} />
          {preview.input.scopes.map((s) => <input key={s} type="hidden" name="scopes" value={s} />)}
          {preview.input.genres.map((g) => <input key={g} type="hidden" name="genres" value={g} />)}
          <button type="submit" className="primary">{editJob ? "この内容で更新" : "この内容で登録して開始"}</button>
        </form>
      )}

      <h2>登録済みの指示</h2>
      {jobs.length === 0 ? (
        <p className="muted">まだありません。</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>指示</th>
              <th style={{ width: 200 }}>進み具合</th>
              <th style={{ width: 220 }}>残り</th>
              <th style={{ width: 300 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {[...jobs].reverse().map((job) => {
              const p = progress.get(job.id);
              const est = estimates.get(job.id);
              return (
                <tr key={job.id}>
                  <td className="summary">
                    <strong>{job.title}</strong>{" "}
                    <span className="badge outline">{JOB_STATUS_NAMES[job.status]}</span>
                    <div className="muted" style={{ whiteSpace: "pre-wrap" }}>{job.instruction}</div>
                    <div className="muted">
                      {job.from_year}〜{job.to_year}年・{job.scopes.map(scopeName).join("・")}・1年 最大{job.max_events_per_year}件
                    </div>
                  </td>
                  <td>
                    {p && (
                      <>
                        <progress value={p.doneUnits} max={p.totalUnits} style={{ width: "100%" }} />
                        <div>
                          {p.doneUnits} / {p.totalUnits}回（出来事 {p.insertedEvents}件）
                        </div>
                        {running.has(job.id) ? (
                          <div><strong>収集中…</strong></div>
                        ) : (
                          p.remaining[0] && job.status !== "completed" && (
                            <div className="muted">次: {p.remaining[0].year}年 {scopeName(p.remaining[0].scope)}</div>
                          )
                        )}
                      </>
                    )}
                  </td>
                  <td>
                    {job.status === "completed" && job.completed_at && (
                      <span className="muted">{new Date(job.completed_at).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })} に完了</span>
                    )}
                    {job.status === "paused" && <span className="muted">一時停止中（定期収集では実行されません）</span>}
                    {est && (
                      <>
                        <div>{formatDays(est.days)}</div>
                        <div className="muted">約{yen(est.costUSD)}</div>
                      </>
                    )}
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      {job.status !== "completed" && (
                        <form action={runJobOnce}>
                          <input type="hidden" name="id" value={job.id} />
                          <RunOnceButton
                            disabled={running.has(job.id)}
                            title={
                              running.has(job.id)
                                ? "この指示は今収集中です。終わってから押せるようになります（ページを再読み込みしてください）"
                                : "次の1回（1年分）を今すぐ実行して、結果を確かめます"
                            }
                          />
                        </form>
                      )}
                      {job.status === "active" && (
                        <form action={setJobStatus}>
                          <input type="hidden" name="id" value={job.id} />
                          <input type="hidden" name="status" value="paused" />
                          <button type="submit">一時停止</button>
                        </form>
                      )}
                      {job.status === "paused" && (
                        <form action={setJobStatus}>
                          <input type="hidden" name="id" value={job.id} />
                          <input type="hidden" name="status" value="active" />
                          <button type="submit" className="ok">再開</button>
                        </form>
                      )}
                      <a className="button" href={`/jobs?edit=${job.id}#form`}>編集</a>
                      <a className="button" href={`/jobs?copy=${job.id}#form`}>コピーして新規</a>
                      <form action={deleteJob}>
                        <input type="hidden" name="id" value={job.id} />
                        <button type="submit" className="danger">削除</button>
                      </form>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
