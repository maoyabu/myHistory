// Imports the retired "世の中の出来事" category into the stock as drafts.
//
//   npm run import-legacy -- <path to MyHistory-WorldEvents....json>
//
// The file is the app's export (設定 > データ管理 > 旧「世の中の出来事」を書き出し（移行用）, DEBUG builds).
// It is a Swift `ExportPackage`; only `payload.entries` is read — `appMeta` (personal data) is ignored.
// Imported events are drafts with genre "top"; review them in the admin before publishing.

import { readFile } from "node:fs/promises";
import { db, fetchAll, isSameTitle, type WorldEventInsert } from "../lib/db";

type LegacyEntry = {
  categoryDefaultKeySnapshot?: string | null;
  dateUnknown: boolean;
  startDate: number; // seconds since 2001-01-01 (Swift JSONEncoder default)
  url: string;
  comment: string;
  tags: string;
  customValuesByNameData: string; // base64 JSON of [fieldName: FieldValueCodable]
};

type LegacyPackage = { payload: { categories: { id: string; defaultKey?: string | null }[]; entries: (LegacyEntry & { categoryID?: string | null })[] } };

const SWIFT_REFERENCE_DATE_MS = Date.UTC(2001, 0, 1);

/** Swift's synthesized Codable for `FieldValueCodable` encodes `.text("x")` as {"text":{"_0":"x"}}. */
function fieldString(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  for (const inner of Object.values(value as Record<string, unknown>)) {
    if (inner && typeof inner === "object" && "_0" in inner) {
      const v = (inner as { _0: unknown })._0;
      if (typeof v === "string") return v.trim();
    }
  }
  return "";
}

/** Date parts in Japan time, since the app stores local midnight. */
function japanDateParts(swiftSeconds: number) {
  const date = new Date(SWIFT_REFERENCE_DATE_MS + swiftSeconds * 1000);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

const DOMESTIC_WORDS = ["日本", "国内", "東京", "大阪", "京都", "北海道", "沖縄"];

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error("取り込むファイルのパスを指定してください。");
  const pkg = JSON.parse(await readFile(path, "utf8")) as LegacyPackage;

  const worldCategoryIDs = new Set(
    pkg.payload.categories.filter((c) => c.defaultKey === "worldEvents").map((c) => c.id),
  );
  const entries = pkg.payload.entries.filter(
    (e) => (e.categoryID && worldCategoryIDs.has(e.categoryID)) || e.categoryDefaultKeySnapshot === "worldEvents",
  );

  const existing = await fetchAll<{ year: number; title: string }>((from, to) =>
    db().from("world_events").select("year, title").range(from, to),
  );

  const rows: WorldEventInsert[] = [];
  let skipped = 0;
  for (const entry of entries) {
    if (entry.dateUnknown) {
      skipped++;
      continue;
    }
    const values = JSON.parse(Buffer.from(entry.customValuesByNameData || "", "base64").toString("utf8") || "{}");
    const title = fieldString(values["出来事"]);
    const place = fieldString(values["どこで"]);
    if (!title) {
      skipped++;
      continue;
    }
    const { year, month, day } = japanDateParts(entry.startDate);
    const duplicate =
      existing.some((e) => e.year === year && isSameTitle(e.title, title)) ||
      rows.some((r) => r.year === year && isSameTitle(r.title, title));
    if (duplicate) {
      skipped++;
      continue;
    }
    const isDomestic = DOMESTIC_WORDS.some((w) => place.includes(w));
    rows.push({
      year,
      // Legacy entries without a real date were stored as Jan 1; keep only the year then.
      month: month === 1 && day === 1 ? null : month,
      day: month === 1 && day === 1 ? null : day,
      scope: isDomestic ? "domestic" : "international",
      genres: ["top"],
      title,
      summary: entry.comment?.trim() ?? "",
      source_urls: entry.url ? [entry.url] : [],
      people: [],
      regions: [],
      countries: place && !isDomestic ? [place] : isDomestic ? ["日本"] : [],
      cities: [],
      keywords: entry.tags ? entry.tags.split(/[,、\s]+/).filter(Boolean) : [],
      status: "draft",
      origin: "legacy",
    });
  }

  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db().from("world_events").insert(rows.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
  console.log(`取り込み: ${rows.length}件 / スキップ: ${skipped}件（重複・日付不明・タイトルなし）`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
