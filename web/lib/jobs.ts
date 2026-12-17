import { getBudgetStatus } from "./budget";
import type { CollectTarget } from "./collector";
import { db, fetchAll } from "./db";
import { GENRE_KEYS, type GenreKey, type ScopeKey } from "./genres";
import type { CollectorSettings } from "./settings";

// 収集指示: free-text collection instructions over a year range. Each job is split into one run
// per (year, scope), worked through newest year first by the daily scheduled collection (ahead of
// the regular genre sweep) until every unit has succeeded. The monthly budget still has priority.

export type JobStatus = "active" | "paused" | "completed";

export type CollectionJob = {
  id: string;
  title: string;
  instruction: string;
  from_year: number;
  to_year: number;
  scopes: ScopeKey[];
  genres: GenreKey[];
  max_events_per_year: number;
  status: JobStatus;
  created_at: string;
  completed_at: string | null;
};

export type JobInput = Pick<
  CollectionJob,
  "title" | "instruction" | "from_year" | "to_year" | "scopes" | "genres" | "max_events_per_year"
>;

export type JobProgress = {
  totalUnits: number;
  doneUnits: number;
  insertedEvents: number;
  /** Remaining units, newest year first. */
  remaining: { year: number; scope: ScopeKey }[];
};

export const JOB_STATUS_NAMES: Record<JobStatus, string> = {
  active: "実行中",
  paused: "一時停止",
  completed: "完了",
};

/** All (year, scope) units of a job, newest year first. */
export function jobUnits(job: Pick<CollectionJob, "from_year" | "to_year" | "scopes">): { year: number; scope: ScopeKey }[] {
  const units: { year: number; scope: ScopeKey }[] = [];
  for (let year = job.to_year; year >= job.from_year; year--) {
    for (const scope of job.scopes) units.push({ year, scope });
  }
  return units;
}

export async function listJobs(): Promise<CollectionJob[]> {
  const { data, error } = await db().from("collection_jobs").select("*").order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as CollectionJob[];
}

export async function getJob(id: string): Promise<CollectionJob | null> {
  const { data } = await db().from("collection_jobs").select("*").eq("id", id).maybeSingle();
  return (data as CollectionJob | null) ?? null;
}

/** Progress of several jobs from their succeeded runs. */
export async function getJobProgress(jobs: CollectionJob[]): Promise<Map<string, JobProgress>> {
  const result = new Map<string, JobProgress>();
  if (jobs.length === 0) return result;
  const runs = await fetchAll<{ job_id: string; year: number; scope: string; inserted_count: number }>((from, to) =>
    db()
      .from("collection_runs")
      .select("job_id, year, scope, inserted_count")
      .in("job_id", jobs.map((j) => j.id))
      .eq("status", "succeeded")
      .range(from, to),
  );
  for (const job of jobs) {
    const mine = runs.filter((r) => r.job_id === job.id);
    const done = new Set(mine.map((r) => `${r.year}|${r.scope}`));
    const units = jobUnits(job);
    const remaining = units.filter((u) => !done.has(`${u.year}|${u.scope}`));
    result.set(job.id, {
      totalUnits: units.length,
      doneUnits: units.length - remaining.length,
      insertedEvents: mine.reduce((sum, r) => sum + (r.inserted_count ?? 0), 0),
      remaining,
    });
  }
  return result;
}

/** Next targets of the active jobs (oldest job first), up to `count`. */
export async function pickJobTargets(count: number): Promise<CollectTarget[]> {
  if (count <= 0) return [];
  // Before the collection_jobs table exists (schema.sql not applied yet) there are simply no jobs.
  const active = (await listJobs().catch(() => [] as CollectionJob[])).filter((j) => j.status === "active");
  // Skip a job that is being collected right now (e.g. "今すぐ1回実行"), so no year runs twice.
  const running = await runningJobIds(active.map((j) => j.id));
  const jobs = active.filter((j) => !running.has(j.id));
  const progress = await getJobProgress(jobs);
  const targets: CollectTarget[] = [];
  for (const job of jobs) {
    for (const unit of progress.get(job.id)?.remaining ?? []) {
      targets.push(jobTarget(job, unit.year, unit.scope));
      if (targets.length >= count) return targets;
    }
  }
  return targets;
}

export function jobTarget(job: CollectionJob, year: number, scope: ScopeKey): CollectTarget {
  return {
    year,
    scope,
    genre: job.genres[0] ?? GENRE_KEYS[0],
    job: {
      id: job.id,
      title: job.title,
      instruction: job.instruction,
      genres: job.genres,
      maxEvents: job.max_events_per_year,
    },
  };
}

/** Marks a job completed once every unit has succeeded. */
export async function completeJobIfDone(jobId: string): Promise<boolean> {
  const job = await getJob(jobId);
  if (!job || job.status === "completed") return false;
  const progress = (await getJobProgress([job])).get(job.id);
  if (!progress || progress.remaining.length > 0) return false;
  const now = new Date().toISOString();
  await db().from("collection_jobs").update({ status: "completed", completed_at: now, updated_at: now }).eq("id", jobId);
  return true;
}

export type JobEstimate = {
  units: number;
  costUSD: number;
  perRunUSD: number;
  /** Scheduled runs per day the settings and budget allow in the long run. */
  runsPerDay: number;
  /** Units of other active jobs that run before this one. */
  queuedBefore: number;
  /** Days until this job is finished (null when nothing can run: 0 runs/day). */
  days: number | null;
  /** Share of one month's budget this job costs. */
  budgetShare: number;
};

/**
 * Estimate for `units` more runs. Jobs run one after another (oldest first) within the daily
 * scheduled slots: min(runs per day, monthly budget / 30 / cost per run).
 */
export async function estimateJob(
  settings: CollectorSettings,
  units: number,
  options: { excludeJobId?: string; createdBefore?: string } = {},
): Promise<JobEstimate> {
  const budget = await getBudgetStatus(settings);
  const perRunUSD = budget.estimatePerRunUSD;
  const byBudget = Math.floor(budget.budgetUSD / 30 / perRunUSD);
  const runsPerDay = Math.max(0, Math.min(settings.runsPerDay, byBudget));

  const others = (await listJobs().catch(() => [] as CollectionJob[])).filter(
    (j) =>
      j.status === "active" &&
      j.id !== options.excludeJobId &&
      (!options.createdBefore || j.created_at < options.createdBefore),
  );
  const progress = await getJobProgress(others);
  const queuedBefore = others.reduce((sum, j) => sum + (progress.get(j.id)?.remaining.length ?? 0), 0);

  return {
    units,
    costUSD: units * perRunUSD,
    perRunUSD,
    runsPerDay,
    queuedBefore,
    days: runsPerDay > 0 ? Math.ceil((queuedBefore + units) / runsPerDay) : null,
    budgetShare: budget.budgetUSD > 0 ? (units * perRunUSD) / budget.budgetUSD : Infinity,
  };
}

/** Validates the 収集指示 form (used by the estimate preview and on save). Throws a message for the user. */
export function parseJobInput(raw: {
  title?: string;
  instruction?: string;
  fromYear?: string;
  toYear?: string;
  scopes: string[];
  genres: string[];
  maxEvents?: string;
}): JobInput {
  const instruction = (raw.instruction ?? "").trim();
  if (instruction.length < 5) throw new Error("指示文を入力してください。");
  if (instruction.length > 1000) throw new Error("指示文は1000字以内にしてください。");
  const currentYear = new Date().getFullYear();
  const fromYear = Number(raw.fromYear);
  const toYear = Number(raw.toYear || raw.fromYear);
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear < 1800 || toYear > currentYear || fromYear > toYear) {
    throw new Error(`年の範囲を正しく指定してください（1800〜${currentYear}年、開始年 ≦ 終了年）。`);
  }
  const scopes = raw.scopes.filter((s): s is ScopeKey => s === "domestic" || s === "international");
  if (scopes.length === 0) throw new Error("地域（国内・海外）を1つ以上選んでください。");
  const genres = raw.genres.filter((g): g is GenreKey => (GENRE_KEYS as string[]).includes(g));
  if (genres.length === 0) throw new Error("集めた出来事に付けるジャンルを1つ以上選んでください。");
  const maxEvents = Number(raw.maxEvents || 10);
  if (!Number.isInteger(maxEvents) || maxEvents < 1 || maxEvents > 20) throw new Error("1年あたりの件数は1〜20で指定してください。");
  const title = (raw.title ?? "").trim() || instruction.replace(/\s+/g, " ").slice(0, 30);
  return {
    title: title.slice(0, 60),
    instruction,
    from_year: fromYear,
    to_year: toYear,
    scopes: [...new Set(scopes)],
    genres: [...new Set(genres)],
    max_events_per_year: maxEvents,
  };
}

/** A run left in "running" longer than this (e.g. a crashed process) no longer blocks the job. */
const RUNNING_STALE_MS = 15 * 60 * 1000;

/** Ids of jobs with a collection in progress right now (manual "今すぐ1回実行" or the scheduled run). */
export async function runningJobIds(jobIds: string[]): Promise<Set<string>> {
  if (jobIds.length === 0) return new Set();
  const { data } = await db()
    .from("collection_runs")
    .select("job_id")
    .in("job_id", jobIds)
    .eq("status", "running")
    .gte("started_at", new Date(Date.now() - RUNNING_STALE_MS).toISOString());
  return new Set((data ?? []).map((r: { job_id: string }) => r.job_id));
}

/**
 * Applies edits to a job. Years already collected are not collected again; a completed job whose
 * range was widened becomes active again, and a job whose remaining years were all removed completes.
 */
export async function updateJob(id: string, input: JobInput): Promise<CollectionJob> {
  const job = await getJob(id);
  if (!job) throw new Error("収集指示が見つかりません。");
  const edited: CollectionJob = { ...job, ...input };
  const remaining = (await getJobProgress([edited])).get(id)?.remaining.length ?? 0;
  const now = new Date().toISOString();
  const status: JobStatus = remaining === 0 ? "completed" : job.status === "completed" ? "active" : job.status;
  const { error } = await db()
    .from("collection_jobs")
    .update({
      ...input,
      status,
      completed_at: status === "completed" ? (job.completed_at ?? now) : null,
      updated_at: now,
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
  return { ...edited, status };
}
