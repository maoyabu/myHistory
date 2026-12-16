import { buildStockJson, STOCK_FILE_NAME } from "@/lib/publish";

export const dynamic = "force-dynamic";

/** Preview of the JSON that will be delivered to the app. */
export async function GET() {
  const { json } = await buildStockJson();
  return new Response(json, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `inline; filename="${STOCK_FILE_NAME}"`,
    },
  });
}
