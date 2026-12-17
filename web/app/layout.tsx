import type { Metadata } from "next";
import Link from "next/link";
import { getCreditStatus } from "@/lib/budget";
import { getSettings } from "@/lib/settings";
import "./globals.css";

export const metadata: Metadata = {
  title: "世の中の出来事ストック管理 | じぶん年表",
  robots: { index: false, follow: false },
};

// The header shows the live credit estimate, so every page renders per request.
export const dynamic = "force-dynamic";

/** Claude API balance shown in the header (estimate; see getCreditStatus). */
async function CreditBadge() {
  try {
    const settings = await getSettings();
    const credit = await getCreditStatus(settings);
    if (!credit) {
      return (
        <Link href="/settings#credit" className="credit-badge muted">
          Claude API 残高: 未登録
        </Link>
      );
    }
    const low = credit.balanceUSD < 5;
    const recorded = new Date(credit.recordedAt).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
    return (
      <Link
        href="/settings#credit"
        className={`credit-badge${low ? " low" : ""}`}
        title={`${recorded} に登録した $${credit.recordedUSD.toFixed(2)} から、その後の収集 ${credit.runsSince}回分の推定費用 $${credit.spentSinceUSD.toFixed(2)} を差し引いた値`}
      >
        Claude API 残高: 約${credit.balanceUSD.toFixed(2)}（約{Math.round(credit.balanceUSD * settings.usdJpyRate).toLocaleString()}円）
      </Link>
    );
  } catch {
    return null;
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">
            じぶん年表 ・ 出来事ストック
          </Link>
          <nav>
            <Link href="/">出来事一覧</Link>
            <Link href="/events/new">手動で追加</Link>
            <Link href="/collect">AI収集</Link>
            <Link href="/jobs">収集指示</Link>
            <Link href="/settings">収集設定</Link>
            <Link href="/publish">アプリへ配信</Link>
          </nav>
          <CreditBadge />
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
