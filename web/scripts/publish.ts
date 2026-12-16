// Writes the published events to a JSON file for the app.
//   npm run publish-stock -- [output path]   (default: ./MyHistory-WorldEventStock.json)
// GitHub Actions uploads the file to the `world-event-stock` release.

import { writeFile } from "node:fs/promises";
import { buildStockJson, STOCK_FILE_NAME } from "../lib/publish";

async function main() {
  const output = process.argv[2] ?? STOCK_FILE_NAME;
  const { json, count } = await buildStockJson();
  await writeFile(output, json, "utf8");
  console.log(`${output}: 公開済みの出来事 ${count}件を書き出しました。`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
