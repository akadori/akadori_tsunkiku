# つんきく

公開サイト: https://akadori.github.io/akadori_tsunkiku/

URLまたはHTMLファイルからページを開き、文章をクリック／タップして聴く日本語のSPAです。React / TypeScript / Viteと[chibi-runtime](https://github.com/simulacra-inc/chibi-runtime)を使用します。

## 起動

Node.js 22以上を使用してください。

```sh
npm ci
npm run dev
```

アプリ: http://127.0.0.1:5173/

```sh
npm run storybook
```

Storybook: http://127.0.0.1:6006/

スマホ（390 × 844）を既定にした6つの画面ストーリーを用意しています。Agentationは`.storybook/preview.tsx`のグローバルデコレーターに組み込んでいます。本体アプリには含まれません。Storybook右下のツールから画面にフィードバックを書き込めます。読み込んだ記事自体は独立したiframeなので、Agentationの注釈対象はアプリUIです。

## 機能

- CORSで取得可能なURLの読み込み／HTMLファイルの取り込み
- 安全なiframeで読みやすく表示し、文章をタップまたはキーボードで選択して読み上げ
- 抽出モデルの編集・複製・保存・選択・削除（モデルと選択状態をlocalStorageに保存）
- 対象と除外範囲のCSSセレクター、記事タイトルの追加、外部リンクの読み方を設定
- 抽出結果のプレビュー、一括読み上げ、抽出済み本文を1件としてリスト保存
- mio / yamatoの声の切り替え、速度変更、再生・停止
- 複数リストの作成・削除、文章の追加・削除・並べ替え、連続再生
- localStorageへの自動保存、JSONによるリストの書き出し・読み込み
- スマホの下部ナビゲーションと設定パネル、デスクトップの3列表示

## 抽出モデル

ページ上部の「抽出モデル」で選択し、「編集」で条件を変更します。「複製して新規」から別のモデルを作れます。編集画面の抽出結果は、現在開いているページに対するプレビューです。

- 初期モデルは`main`のみを読みます。`main`がない場合は再生・保存を無効にし、別の範囲へ自動で広げません。
- はてなブログ用の`.entry-content`と、Readabilityによる「記事を自動抽出」も選べます。
- `#main`などのIDや`.entry-content`などのクラスも対象・除外条件に指定できます。対象が複数ある場合はページ順で読み、入れ子の要素は二重に読みません。
- 外部リンクは元ページとホスト名が異なるHTTP(S)リンクです。初期値は`<{domain} のリンク>`に置換します。`{domain}`以外の箇所は自由に編集でき、「表示テキストを読む」「読み飛ばす」も選べます。リンク先への追加アクセスは行いません。
- URL不明のHTMLファイルでは、絶対URLを外部とし、相対URLは表示テキストを読みます。
- 条件は抽出と新規保存に反映されます。以前保存した文章を変更したい場合は、新しいモデルでページを抽出して再保存してください。

## 制約とデータの扱い

任意の外部URLをiframeで開いても、同一オリジンポリシーによりクリックした要素の文章は取得できません。このアプリは許可されたHTMLをブラウザのfetchで取得し、無害化したコピーをiframeのsrcdocで表示します。CORSで取得できない場合は、元ページをブラウザの「ページを別名で保存」でHTMLとして保存し、取り込んでください。プロキシやアプリ専用のサーバーは使いません。

記事の元の見た目やJavaScriptによる動的コンテンツは再現しません。スクリプト、フォーム、スタイル、画像、外部埋め込みを取り除き、iframeのsandboxとCSPで実行・通信を制限します。HTMLは5 MBまでです。認証が必要なページのURL取得には対応していません。

音声はWeb Worker上のchibi-yomiとchibi-ttsで生成し、Web Audioで再生します。記事は合成時だけ短く区切り、再生中に次の音声を1つ先読みして順番に連続再生します。装飾記号などモデルが読みを生成できない区間はスキップします。本文の自動抽出はページの構造に依存し、すべてのサイトで正確とは限りません。初回はHugging Faceからモデルと辞書（約10 MB）を取得し、ブラウザにキャッシュします。停止時は音声出力とWorkerを停止します。キャッシュされたモデルは次の起動時に再利用します。読み上げる文章を音声合成サーバーに送信しません。URL先・モデル配布元への通信は発生します。フォントは端末標準のものを使用し、Webフォントは取得しません。

HTTPS（開発時はlocalhost可）、WebAssembly SIMD、Web Worker、Web Audio、Cache Storageに対応したブラウザを使用してください。Chromeのデスクトップ自動テストで動作確認しています。実機のiOS / Androidでの動作は未検証です。ローカル保存リストはブラウザ間・端末間では同期されません。

## 検証とビルド

```sh
npm run build
npm run build-storybook
npm test
```

E2Eテストはインストール済みのGoogle Chromeを使用します。テスト対象はモバイルでの選択・停止・リスト管理と再読み込み後の保存、危険なHTMLの無害化、URL取得成功・失敗時の挙動です。自動テストでは音声Workerをモックし、外部モデルの可用性に依存しないようにしています。別途、実モデルの取得から音声生成・Web Audioの再生状態への遷移までChromeで確認しています（音声品質の聴取評価は含みません）。

ビルドした`dist/`を静的ホスティングへ配置できます。Storybookの出力は`storybook-static/`です。

参考: [chibi-tts / chibi-yomiの紹介記事](https://nyosegawa.com/posts/chibi-tts-and-chibi-yomi/)

## GitHub Pagesへの公開

`main`へのpushで`.github/workflows/deploy.yml`がアプリ本体をビルドして公開します。PagesのソースはGitHub Actionsです。`actions/configure-pages`から取得したベースパスを`BASE_PATH`環境変数でViteに渡し、サブディレクトリ内でもWorker・WASM・アセットが正しく読み込まれるようにしています。Storybookや端末の保存データは公開成果物に含めません。

公開構成をローカルで確認する場合:

```sh
BASE_PATH=/akadori_tsunkiku/ npm run build
BASE_PATH=/akadori_tsunkiku/ npm run preview
```
