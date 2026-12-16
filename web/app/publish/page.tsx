import { startPublish } from "../actions";
import { db } from "@/lib/db";
import { actionsUrl, canDispatch } from "@/lib/github";
import { STOCK_FILE_NAME, STOCK_RELEASE_TAG } from "@/lib/publish";

export const dynamic = "force-dynamic";

export default async function PublishPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; error?: string }>;
}) {
  const { message, error } = await searchParams;
  const { count } = await db()
    .from("world_events")
    .select("id", { count: "exact", head: true })
    .eq("status", "published");
  const repo = process.env.GITHUB_REPOSITORY ?? "maoyabu/myhistory";

  return (
    <>
      <h1>アプリへ配信</h1>
      {message && <div className="notice">{message}</div>}
      {error && <div className="notice error">{error}</div>}

      <div className="card">
        <p style={{ marginTop: 0 }}>
          状態が「公開」の出来事 <strong>{count ?? 0}件</strong> を JSON にまとめ、GitHub Releases（タグ <code>{STOCK_RELEASE_TAG}</code>）にアップロードします。
          アプリは年表を開くたび（アプリに戻ったときも）に最新の内容を読み込みます。
        </p>
        <p className="muted">
          配信先: https://github.com/{repo}/releases/download/{STOCK_RELEASE_TAG}/{STOCK_FILE_NAME}
          <br />
          配信は毎日、定期収集（3:23）が終わった直後と、予備の 5:47 に自動で実行されます（<a href={actionsUrl()} target="_blank" rel="noreferrer">GitHub Actions</a>）。
          {canDispatch() && " また、出来事を公開・公開取り消し・編集・削除すると、その場で自動的に配信されます。"}
        </p>
        <form action={startPublish} className="row">
          <button type="submit" className="primary" disabled={!canDispatch()}>
            今すぐ配信
          </button>
          <a className="button" href="/stock" target="_blank">配信内容（JSON）をプレビュー</a>
        </form>
        {!canDispatch() && (
          <div className="notice error" style={{ marginTop: 12, marginBottom: 0 }}>
            「今すぐ配信」は GitHub と連携するトークン（<code>GITHUB_DISPATCH_TOKEN</code>）が未設定のため押せません。
            GitHub の Actions から「Publish world events」を手動実行するか、プレビューの JSON をリリース
            （タグ <code>{STOCK_RELEASE_TAG}</code>）に <code>{STOCK_FILE_NAME}</code> という名前でアップロードしてください。
          </div>
        )}
      </div>
    </>
  );
}
