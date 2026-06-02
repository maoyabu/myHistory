# 変更履歴

このファイルには、My History アプリに加えた変更を日時付きで記録する。

## 記録ルール

- 変更のたびに、最新の変更を一番上に追記する。
- 日時は `YYYY-MM-DD HH:mm:ss JST` 形式で記録する。
- コード変更だけでなく、仕様書、設定、アセット、データモデル、ビルド設定の変更も記録する。
- 可能な範囲で、変更対象ファイルと確認内容も記録する。

## テンプレート

```markdown
## YYYY-MM-DD HH:mm:ss JST

- 種別: 機能追加 / 仕様変更 / バグ修正 / UI変更 / データモデル変更 / ドキュメント / その他
- 対象: 変更したファイルまたは機能名
- 内容: 何を変更したか
- 影響範囲: ユーザー操作、保存データ、同期、バックアップなどへの影響
- 確認: 実施した確認内容
```

## 2026-05-22 12:34:59 JST

- 種別: バグ修正
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: iPad ビルドで `URL` を `sheet(item:)` に渡していたため `Identifiable` 準拠エラーが発生していた問題を修正した。履歴書PDFと職務履歴書PDFの共有シートを `sheet(isPresented:)` に変更した。
- 影響範囲: iPhone、iPad のPDF共有シート表示。
- 確認: `ContentView.swift` の Xcode 診断で該当エラーが解消していること、Xcode ビルドが成功することを確認。

## 2026-05-22 11:26:35 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: 年表画面の上部操作バーを独立したビューに分離し、写真パネル表示時は右側の写真表示領域分の余白を確保して、フリーワード検索欄と追加ボタンが写真パネルにはみ出さないようにした。
- 影響範囲: iPad、macOS などの横幅が広い年表画面。
- 確認: `ContentView.swift` の Xcode 診断で問題がないこと、Xcode ビルドが成功することを確認。

## 2026-05-22 11:20:30 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: 個人設定画面で、掲載用写真、生年月日、性別、血液型の入力ブロックを氏・名入力欄の直下へ移動した。
- 影響範囲: iPhone、iPad、macOS の個人設定画面。
- 確認: `ContentView.swift` の Xcode 診断で問題がないこと、Xcode ビルドが成功することを確認。

## 2026-05-22 11:13:28 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: サイドバーの各メニュー行を単一の行リストに統一し、行の高さと上下余白を固定して、MyHistory一覧、小カード、リスト、年表、検索、履歴書、職務履歴書の間隔が同一になるようにした。
- 影響範囲: iPhone、iPad、macOS のサイドメニュー。
- 確認: `ContentView.swift` の Xcode 診断で問題がないこと、Xcode ビルドが成功することを確認。

## 2026-05-22 11:02:28 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: 職務履歴書画面の一覧カードから職務アピールポイント本文を外し、右側ボタン名を「アピールポイント」に変更した。履歴書と職務履歴書のPDF出力ボタンを画面右上のツールバーへ移動した。サイドメニューの小カード・リストをMyHistory一覧と同じサイズ、同じ列、アイコン付きの表示に変更した。
- 影響範囲: iPhone、iPad、macOS のサイドメニュー、履歴書画面、職務履歴書画面。
- 確認: `ContentView.swift` の Xcode 診断で問題がないこと、Xcode ビルドが成功することを確認。

## 2026-05-22 10:53:01 JST

- 種別: 機能追加
- 対象: `My History/ContentView.swift`, `doc/SPECIFICATION.md`, `doc/CHANGELOG.md`
- 内容: サイドバーの履歴書表示位置を検索の下へ移動し、職務履歴書画面を追加した。職務・会社履歴をもとに職務経歴、職務内容、職務アピールポイント、自己PR、資格・特技、活かせる経験・知識・技術等を表示し、PDF出力できるようにした。職務履歴書の見出しは中央寄せの黒地白字にした。
- 影響範囲: iPhone、iPad、macOS のサイドバー、職務履歴書画面、職務履歴書PDF出力。
- 確認: `ContentView.swift` の Xcode 診断で問題がないこと、Xcode ビルドが成功することを確認。

## 2026-05-22 10:45:45 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: 履歴書PDFでは詳細列を出力しないようにし、詳細列用の縦罫線も表示しないようにした。学歴・職歴の長い文字列は省略せず折り返して全量表示し、PDF生成時も固定高さに押し込めず内容の高さに合わせてレンダリングするようにした。
- 影響範囲: iPhone、iPad、macOS の履歴書PDF出力。アプリ内の履歴書画面では詳細ボタンを維持。
- 確認: `ContentView.swift` の Xcode 診断で問題がないこと、Xcode ビルドが成功することを確認。

## 2026-05-22 10:36:51 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: 履歴書画面のタイトル文字を大きくし、学歴・職歴の黒い見出し帯を太めにした。掲載用写真の表示領域をプロフィール表の高さに合わせて拡大した。
- 影響範囲: iPhone、iPad、macOS の履歴書画面とPDF出力時の履歴書レイアウト。
- 確認: `ContentView.swift` の Xcode 診断で問題がないことを確認。

## 2026-05-22 10:26:25 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: 履歴書画面のプロフィール表、学歴表、職歴表の罫線を行単位の枠線と固定位置の縦線で描画する方式に変更し、複数行テキストでも氏名欄、写真欄、期間欄、内容欄、詳細欄の罫線がずれないようにした。
- 影響範囲: iPhone、iPad、macOS の履歴書画面とPDF出力時の履歴書レイアウト。
- 確認: `ContentView.swift` の Xcode 診断で問題がないことを確認。

## 2026-05-22 10:07:32 JST

- 種別: 機能追加
- 対象: `Models.swift`, `My History/ContentView.swift`, `doc/SPECIFICATION.md`, `doc/CHANGELOG.md`
- 内容: 個人設定、学歴、職務・会社履歴をもとに履歴書を表示する画面を追加した。学歴・職歴の詳細ボタンからモーダルで詳細情報を表示できるようにし、履歴書PDFをiOSでは共有、macOSでは保存できるようにした。履歴書表示に必要なメールと性別を個人設定項目へ追加した。
- 影響範囲: iPhone、iPad、macOS のサイドバー、履歴書画面、個人設定、AppMeta データモデル、PDF書き出し。
- 確認: `ContentView.swift` と `Models.swift` の Xcode 診断で問題がないこと、Xcode ビルドが成功することを確認。

## 2026-05-22 09:53:33 JST

- 種別: 機能追加
- 対象: `Models.swift`, `My History/ContentView.swift`, `doc/SPECIFICATION.md`, `doc/CHANGELOG.md`
- 内容: 個人設定に履歴書・職務履歴書作成用の基本項目を追加した。氏名は氏よみ、名よみ、氏、名に分けて登録する形へ変更し、住所、電話番号、職務要約、資格・特技、活かせる経験・知識・技術等、自己PR、掲載用写真を保存できるようにした。
- 影響範囲: iPhone、iPad、macOS の個人設定画面、AppMeta データモデル、JSON 書き出し・取り込み時のアプリメタ情報。
- 確認: `ContentView.swift` と `Models.swift` の Xcode 診断で問題がないことを確認。

## 2026-05-20 12:03:14 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/SPECIFICATION.md`, `doc/CHANGELOG.md`
- 内容: 一覧、小カード、リスト、年表の上部コントロールをカテゴリー絞り込み、件数表示、フリーワード検索の順に統一した。年表にもカテゴリー絞り込み件数とフリーワード検索を追加した。
- 影響範囲: iPhone、iPad、macOS の MyHistory 一覧系表示と年表画面。
- 確認: `ContentView.swift` の Xcode 診断で問題がないことを確認。

## 2026-05-20 11:40:40 JST

- 種別: UI変更
- 対象: `My History/ContentView.swift`, `doc/CHANGELOG.md`
- 内容: 年表画面下部の検索欄、直近検索語、検索ワードランキング、検索結果表示を削除した。
- 影響範囲: iPhone、iPad、macOS の年表画面。独立した検索画面の検索機能と検索履歴は維持。
- 確認: 年表専用の検索 UI 呼び出しと関連する状態・関数を削除した。

## 2026-05-20 11:30:33 JST

- 種別: ドキュメント
- 対象: `doc/SPECIFICATION.md`, `doc/CHANGELOG.md`
- 内容: 仕様書と変更履歴の配置場所をリポジトリ直下から `doc/` 配下へ移動した。
- 影響範囲: アプリの動作、保存データ、ビルド設定への影響なし。
- 確認: `doc/` 配下に両ファイルが存在することを確認。

## 2026-05-20 11:26:50 JST

- 種別: ドキュメント
- 対象: `doc/SPECIFICATION.md`, `doc/CHANGELOG.md`
- 内容: アプリの現行コードをもとに、全体仕様書と変更履歴ファイルを新規作成した。
- 影響範囲: アプリの動作、保存データ、ビルド設定への影響なし。
- 確認: 主要 Swift ファイルの構成、データモデル、画面、バックアップ、検索、設定機能を確認し、仕様書へ反映した。
