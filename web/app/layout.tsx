import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "世の中の出来事ストック管理 | じぶん年表",
  robots: { index: false, follow: false },
};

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
            <Link href="/settings">収集設定</Link>
            <Link href="/publish">アプリへ配信</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
