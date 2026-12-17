import { db, fetchAll } from "./db";
import type { CollectTarget } from "./collector";
import type { CollectorSettings } from "./settings";

// Chooses what the scheduled (cron) collection should work on next, within the range set on
// the 収集設定 page:
// 1. the current year, re-collected when the last successful run is older than `refreshDays`
// 2. past years that have never been collected successfully, newest year first

export async function pickScheduledTargets(settings: CollectorSettings, count: number): Promise<CollectTarget[]> {
  if (count <= 0) return [];
  const currentYear = new Date().getFullYear();
  const toYear = Math.min(settings.toYear ?? currentYear, currentYear);

  type RunKey = { year: number; genre: string; scope: string; started_at: string };
  const query = (excludeJobs: boolean) =>
    fetchAll<RunKey>((from, to) => {
      let q = db()
        .from("collection_runs")
        .select("year, genre, scope, started_at")
        .eq("status", "succeeded")
        .gte("year", settings.fromYear);
      // Runs for a 収集指示 cover the instruction, not the genre, so they do not count here.
      if (excludeJobs) q = q.is("job_id", null);
      return q.range(from, to);
    });
  // Fall back when the job_id column has not been added yet (older schema).
  const runs = await query(true).catch(() => query(false));
  const lastRun = new Map<string, number>();
  for (const run of runs) {
    const key = `${run.year}|${run.genre}|${run.scope}`;
    const time = Date.parse(run.started_at);
    if (!lastRun.has(key) || lastRun.get(key)! < time) lastRun.set(key, time);
  }

  const refreshBefore = Date.now() - settings.refreshDays * 24 * 60 * 60 * 1000;
  const due: CollectTarget[] = [];
  for (let year = toYear; year >= settings.fromYear; year--) {
    for (const genre of settings.genres) {
      for (const scope of settings.scopes) {
        const last = lastRun.get(`${year}|${genre}|${scope}`);
        const isDue = year === currentYear ? !last || last < refreshBefore : !last;
        if (isDue) due.push({ year, genre, scope });
        if (due.length >= count) return due;
      }
    }
  }
  return due;
}
