# 建築図面 AI Analyzer

建築図面の文字・記号・材料・厚さ・寸法を抽出し、図面上の位置と一緒に人が確認・修正する MVP。Next.js のみで動作します。

![解析画面（Test Provider）](docs/screenshot.png)

## セットアップ

Node.js 24 LTS を推奨（最低 22.13）。`.nvmrc` を用意しています。

```sh
nvm use
npm ci
cp .env.local.example .env.local
npm run dev
```

http://127.0.0.1:3000 を開き、「サンプル図面で試す」を押すと、API キーなしで一通りの操作を試せます（下記「操作」）。初期設定は Test Provider のため API キーは不要です。PDF.js worker・日本語文字マップ・代替フォントは `npm ci` / `npm install` の postinstall で public にコピーします。

## Provider 設定

`.env.local` を編集し、開発サーバーを再起動してください。現在のモードは画面右上のバッジ（「固定サンプル（Test Provider）」または「実API（OpenAI連携）」）と、各画面の説明欄に常に表示されます。サーバーの設定は `GET /api/provider`（`{"provider":"test"|"openai"|"invalid"}`。キーは返しません）から取得します。

### Test Provider

```dotenv
DRAWING_ANALYZER_PROVIDER=test
```

画像にかかわらず壁記号 W-01 の固定結果を返します。結果の warnings にテストデータであることを表示します。

### OpenAI

```dotenv
DRAWING_ANALYZER_PROVIDER=openai
OPENAI_API_KEY=your-api-key
OPENAI_MODEL=gpt-6-luna
```

画像入力と Structured Outputs に対応するモデルを指定してください。公式 SDK の Responses API `responses.parse` と `zodTextFormat` を利用しています。[OpenAI Structured Outputs 公式ドキュメント](https://developers.openai.com/api/docs/guides/structured-outputs)

キーはサーバー専用モジュールからのみ参照します。`NEXT_PUBLIC_` は付けないでください。送信は `store: false`、タイムアウト60秒、SDK自動リトライなしです。実際のモデル利用可否・精度・費用は利用アカウントとモデルに依存します。

## 操作

### まず試す（サンプル図面）

トップの「サンプル図面で試す」を1回押すと、同梱の架空の平面図（`public/samples/fictional-floor-plan-sample.png`）を読み込み、そのまま解析まで進みます。Test Provider（固定サンプル）のときだけ自動で解析を始めます。実API（OpenAI連携）のときは API 利用料が発生するため、読み込み後に「解析開始」を自分で押します。

Test Provider は画像の内容を解析せず、壁記号 W-01 の固定結果を返します。サンプル図面は、その固定の枠がちょうど図面内の「W-01 GB-R 12.5」に重なるように作ってあります。自分の図面を選んだ場合は、同じ固定の枠が図面と無関係な位置に出ます（実AIの結果ではありません）。

サンプル図面は、このデモのために新規に作成した架空の平面図です（実在の建物・顧客の図面、外部の素材は使っていません）。元データは同じ場所の `fictional-floor-plan-sample.svg` で、PNG はその SVG を 1200×800 で書き出したものです。`public/samples/building-plan-pro-sample-*` は出所が記録されていないため、アプリからは参照していません。

### 手順

画面上部に「解析する → 候補を確認 → 項目を修正 → JSONを出力」の手順と、次の操作が表示されます。

1. PDF / PNG / JPEG を選択、またはドロップ（最大20 MB）。「解析画面へ」で図面を表示。PDF は前へ・次へでページ切替。
2. 「解析開始」。表示中のページを全体画像と重なり付きの拡大タイルに分けて解析します。進捗を表示し、「中止」で停止できます。
3. 結果一覧または Bounding Box をクリックして相互選択。選んだ候補の直下に修正フォームが開きます。
4. type / label / material / thicknessMm / dimensionMm / roomName / roomNumber / areaSqm / normalizedText / notes を編集し「変更を保存」。空欄は null。rawTextはOCR原文として読み取り専用で表示します。
5. 結果パネル右上の「JSON Export」で現在ページの修正済み結果を取得。

ページごとの結果・修正は画面内に保持します。再解析するとそのページの修正を上書きします。別の図面への移動・再読み込みで解析結果は失われます。

## 構成

```text
Browser: upload → high-resolution PDF.js / image decode → PNG preview
   ↓ overview + overlapping tiles (at most 2 tile requests concurrently)
   ↓ POST /api/analyze (multipart image + pageNumber + optional view)
Route Handler: size / MIME / signature validation
   ↓ analyzeDrawing(DrawingAnalyzer)
TestDrawingAnalyzer | OpenAIDrawingAnalyzer
   ↓ shared Zod schema validation
Browser: local bbox → page bbox → IoU + rawText merge
   ↓
Result panel ↔ Bounding boxes → manual edit → JSON export
```

- `src/app`: `/`, `/analyze`, `/api/analyze`, `/api/provider`
- `src/components/provider`: 解析モード（固定サンプル／実API）のバッジ・説明
- `src/components/drawing`: アップロード、セッション、図面と枠の表示
- `src/components/analysis`: 結果一覧、修正、エクスポート
- `src/features/drawing-analysis/domain`: 共通型・Zod・座標変換
- `src/features/drawing-analysis/application`: Provider に依存しない解析と検証
- `src/features/drawing-analysis/infrastructure/ai`: Adapter interface と2つの実装
- `src/lib/pdf`: PDF.js の読込・Canvas 描画
- `src/lib/file`: MIME・サイズ・ファイルシグネチャ検証
- `src/lib/image`: 高解像度上限、拡大タイル生成とAPI送信

依存: Next.js / React / TypeScript / Tailwind CSS / Zod / pdfjs-dist / OpenAI公式SDK。テストは Vitest・Testing Library・Playwright。

## 検証コマンド

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

本番ビルドには Webpack を使用します。この検証環境では Turbopack の CSS 処理にポート利用エラーが発生したためです。開発サーバーは Turbopack で動作確認済みです。

E2E はポート3100（使用中なら `E2E_PORT=3200 npm run test:e2e`）・専用出力先 `.next-e2e` で独立した開発サーバーを Test Provider 設定で起動します。通常の開発サーバーと同時に利用できます。外部 AI の呼び出しはありません。PNG・JPEG のアップロード、解析、相互選択、修正とダウンロード内容、2ページPDFの表示・切替・結果保持、破損PDF、API入力エラーを検証します。「サンプル図面で試す」から修正済みJSON出力までの1クリック導線、固定サンプルと実API（API応答はスタブ）の表示の区別、実APIモードで自動解析しないことも検証し、その画面を `docs/screenshot.png` に保存します。

単体・コンポーネントテストはスキーマ、範囲外bbox、重複ID、座標変換、ファイル検証、選択、編集、出力、APIの不正入力・サイズ制限・キー未設定・空/不正出力・タイムアウト・Rate Limitを対象とします。

## 全体解析とタイル解析

- PDFの描画は最大4倍（288dpi相当）。長辺6000px・2400万画素を上限にします。PNG/JPEGもこの上限まで保持し、元画像以上への拡大はしません。
- 全体画像は長辺2400pxまで縮小して1回解析し、その後、高解像度の元画像から最大1536pxのタイルを生成します。縮小した全体画像から切り出す構成ではありません。
- タイルは約15%重ねます。端だけ極端に重ならないようタイル幅を調整し、ピクセル単位の領域を座標変換にも使います。両辺1536px以下の画像は全体解析だけで済ませます。
- 最大25タイル＋全体1回。タイルは2件まで同時に処理し、生成画像も必要なものだけ保持します。領域ごとに1回APIを呼ぶため、費用・時間は従来より増えます。
- APIは `image` / `pageNumber` に加え、任意の `view` JSON（`kind: overview | tile`、ページに対する正規化 `bounds`）を受け取ります。API応答のbboxは送信画像基準です。
- ページ座標は `x = region.x + local.x × region.width`（yも同様）、`width = local.width × region.width`（heightも同様）で変換します。
- 異なる解析画像間で、type一致・rawTextの完全一致・IoU 0.45以上の要素を統合します。全角・半角、空白、改行、大文字・小文字の違いは同一視しません。空または空白のみのrawText、別位置の同じタグ、別タグ、同じ解析画像内の要素は自動統合しません。
- bboxと文字は内部境界で切れていないタイルを優先し、切れたタイルより全体画像を優先します。自己申告confidenceを根拠に採否を決めたり、平均して確率のように扱ったりしません。
- 一部の失敗時は成功した領域をまとめ「結果は不完全」と警告します。認証・設定・利用上限エラーでは追加送信を停止。中止時は新しい結果で置換しません。送信済みリクエストの課金取り消しは保証されません。
- Test Providerは元のW-01固定結果を維持します。タイルでは実体全体が収まる領域だけにローカル座標で返し、位置変換・重複統合もキーなしで確認できます。

### 抽出データ

新しいtype: `door` / `window` / `wall_tag` / `grid` / `detail` / `schedule` / `title_block`。

- `properties.roomName`: 室名
- `properties.roomNumber`: 室番号（文字列。先頭ゼロを保持）
- `properties.areaSqm`: 明示された面積をm²で格納。図形からの推測は禁止
- `properties.normalizedText`: AIによる表記・単位の正規化結果
- `rawText`: AIが転記したOCR原文。プロンプト・座標変換・重複統合で正規化しません。編集画面では読み取り専用です。
- `confidence`: AIの自己申告値。スキーマ・プロンプト・UIで明記します。

アプリとAIのStructured Outputで同じ必須nullable項目を要求します。不足項目の補完は行いません。D02・D03・D04など別実体のタグには別々の要素とbboxを返すよう指示します。

主な調整箇所: `src/lib/image/render-limits.ts`（解像度）、`src/features/drawing-analysis/domain/tiles.ts`（タイル・重なり）、`src/features/drawing-analysis/domain/merge-analyses.ts`（IoU閾値）、`src/features/drawing-analysis/infrastructure/ai/drawing-analysis-prompt.ts`（抽出指示）。

## 制約とセキュリティ

- AI 結果は確定情報ではありません。OCR・位置推定の精度評価や実務利用の承認は行っていません。AI confidence は統計的に校正された確率ではありません。
- ファイル・結果の永続化、認証、利用者別のレート制限はありません。ローカル PoC 向けです。共有公開時は認証・アクセス制限・費用上限を追加してください。
- OpenAI 設定時、現在ページの画像を外部 Provider に送信します。実案件の秘密図面を無断で送信しないでください。`store: false` は Provider のあらゆる保持を禁止する指定ではありません。
- `.env.local` は Git 対象外。APIのエラーにはキー・Providerレスポンス全文を出しません。サーバー側に画像を保存しません。
- 現在ページのみ解析。PDF全ページの一括処理はありません。暗号化PDFは非対応です。
- PDFは最大4倍、長辺6000px・2400万画素を上限に描画します。巨大・高密度図面では細字が失われる場合があります。解析APIは1画像10 MBまで。大きなPDFの展開時にはブラウザのメモリを使用します。
- APIはPNG/JPEG/WebPを受け付けますが、アップロードUIはPDF/PNG/JPEGのみ。MIMEとシグネチャ確認は完全な画像デコード検証ではありません。
- 枠のドラッグ・サイズ変更、ズーム、追加・削除は未実装。枠は正規化座標でリサイズに追随します。
- bboxの範囲外や重複IDなど不正なAI出力はエラーにします。自動補正・自動確定はしません。
- タイル化は認識精度や1実体1要素を保証しません。OCR誤読でrawTextが一致しない重複や、大きくずれたbboxは残ることがあります。大きい実体・表がタイルをまたぐ場合も人の確認が必要です。
- OpenAIの実APIを使う精度・疎通確認はAPIキーを設定した環境で別途実施してください。

## Roadmap

- Phase 2: 仕様書アップロード、壁記号との突合、出典表示。必要性を確認して Document Search / RAG を検討。
- Phase 3: DXF / IFC。DWGはライブラリ・ライセンス・変換環境を調査してから判断。
- 法規適合判定、正式積算、認証・課金・多人数案件管理は本MVPの対象外。

## コードスタイル

ESLint と Prettier を使って、import とコードの見た目を統一します。

```sh
npm run lint:fix      # import順序・未使用import・修正可能なルールを自動修正
npm run format        # TS / TSX / CSS / JSON / Markdown を整形
npm run check         # lint + 整形チェック + 型チェック + 単体テスト
```

- `eslint-plugin-simple-import-sort`: 副作用 → Node標準 → 外部パッケージ → `@/` → 相対パスの順にimportを整理。副作用import同士の実行順序は保持します。
- `eslint-plugin-unused-imports`: 未使用importを検出・自動削除。未使用変数もエラーにします。意図的に未使用の引数・catch変数は `_` で始められます。
- TypeScript: 型専用importを `import type` で分離し、明示的な `any` を禁止します。
- ESLint: 厳密な比較、波括弧、`const`、オブジェクトの省略記法を統一。Next.js / React / Hooksの既存ルールを維持します。
- `prettier` + `eslint-config-prettier`: 2スペース、シングルクォート、セミコロン、100文字を目安とした改行。ESLintと整形ルールが競合しない設定です。
- `.editorconfig`: エディタの改行コード・インデントを統一。
- 生成物・PDF.js配信アセット・ロックファイルは整形対象外。`lint` は警告も失敗として扱います。

エディタで保存時整形を使う場合はPrettier、保存時修正にはESLintの拡張機能を利用できます。`npm run format:check` で書き換えずに整形状態だけ確認できます。

### 長時間のAI解析

全体画像・各タイルそれぞれのAI応答を最大10分待ちます。APIルートの実行時間設定は660秒、ブラウザの待機上限は690秒です。解析中は領域数の進捗を表示し、中止できます。ページ全体では領域数に応じて10分以上かかる場合があります。自動再試行は行いません。

デプロイ先やリバースプロキシにも長時間リクエストを許可する設定が必要です。Next.jsのmaxDurationではホスティング側の上限を超えられません。長時間接続を許可できない環境では、ジョブ保存とポーリングによる非同期処理が必要です（現時点では未実装）。

### 解析結果の詳細確認

- 結果上部に検出件数と要確認件数を表示します。要確認は検出件数の内数で、理由が複数あっても1件として数えます。
- 「要確認のみ表示」で候補を絞り込み、要素を選ぶと図面上の位置を強調します。種類不明、AI confidenceが不明・0.7未満、室名・寸法値が未取得の要素が対象です。室番号や面積などの任意項目の欠落だけでは要確認にしません。
- 「種類別の件数・要確認の基準」「選択した要素の詳細」を開くと、内訳や座標、抽出項目、AIの補足を確認できます。編集した値は件数・判定にも反映されます。
- 「直近の解析状況」で領域ごとの成功・失敗・中止・未実行、重複統合前の件数、エラーを確認できます。「位置」で対象領域を図面上に強調できます。再解析の失敗・中止時も前回の結果は保持し、直近の実行状況とは分けて表示します。
- 正解データがないため、未検出数や検出率は算出しません。全領域の解析成功も検出漏れがないことを保証しません。領域の実行状況は画面内のセッション情報で、JSON Exportは抽出結果を出力します。

### 一覧・図面の表示フィルター

結果パネルの「要確認のみ表示」「type別表示（複数選択）」「confidenceで絞り込み」は、一覧と図面上のbboxに同時に適用されます。複数の条件はAND条件です。初期状態は全件表示です。

- typeは現在定義されている全種類から選べます。「全typeを選択」「全typeを解除」も利用できます。
- confidenceは0.3 / 0.5 / 0.7 / 0.9 / 1未満を選択できます。境界値と同じ値は含みません。閾値指定時は初期設定でnullも表示し、「confidence不明（null）も表示」を外すと除外します。「全件」ではnullも含みます。
- 「フィルターをリセット」で全件表示に戻ります。条件はページ切り替え・再解析後も維持されますが、再読み込みではリセットされます。
- 枠は通常時も表示し、ラベルはhover・フォーカス・選択時に表示します。タッチ操作では枠をタップして選択できます。
- フィルターで隠れた要素の選択は解除します。編集中の未保存内容は保存してから条件を変更してください。
- 表示件数はフィルター適用後、集計とJSON Exportは全件が対象です。要確認判定・AI解析・抽出スキーマは変更していません。
