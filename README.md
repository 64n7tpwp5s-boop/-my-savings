# MY SAVINGS

iPhone向けの貯金記録・将来予測Webアプリです。GitHub Pages + Supabaseで動作します。

## ファイル
- `index.html` / `styles.css` / `app.js` : アプリ本体
- `config.js` : Supabase接続情報（公開用 anon / publishable key のみ）
- `supabase.sql` : テーブル・RLS設定
- `manifest.webmanifest` / `sw.js` / `icon.svg` : PWA対応

## 1. Supabaseの準備
1. https://supabase.com/ でプロジェクトを作成します。
2. SQL Editorを開き、`supabase.sql` の内容を貼り付けて実行します。
3. Authentication → URL Configuration で Site URL に公開予定のGitHub Pages URLを設定します。
4. Redirect URLs にも `https://<GitHubユーザー名>.github.io/<リポジトリ名>/` を追加します。
5. Authentication → Providers → Email が有効であることを確認します。Magic Linkを利用します。
6. Project Settings → API から Project URL と anon / publishable key をコピーします。

## 2. 接続情報の設定
`config.js` を編集します。

```js
window.MY_SAVINGS_CONFIG = {
  SUPABASE_URL: "https://xxxxxxxx.supabase.co",
  SUPABASE_ANON_KEY: "eyJ..."
};
```

**service_role / secret key は絶対にフロントエンドへ記載しないでください。** 公開キーを使い、ユーザー分離はRLSで保護します。

## 3. GitHub Pagesで公開
1. GitHubで新しいPublicまたはPrivateリポジトリを作成します（Pagesの利用条件はプラン・リポジトリ設定に従います）。
2. ZIPを解凍し、ファイル一式をリポジトリのルートへアップロードしてCommitします。
3. Repository → Settings → Pages → Build and deployment で `Deploy from a branch` を選択します。
4. Branchを `main`、folderを `/ (root)` にしてSaveします。
5. 表示されたURLをSupabaseの Site URL / Redirect URLs に設定します。
6. 公開URLを開き、メールアドレスでログインします。

## 4. iPhoneのホーム画面に追加
1. iPhoneのSafariでGitHub PagesのURLを開きます。
2. 共有ボタン →「ホーム画面に追加」→「追加」を選択します。
3. 追加されたMY SAVINGSアイコンから起動できます。

## 5. 計算ルール
- 現在残高 = 開始時点の貯金残高 + 開始年月以降に保存した実績の合計
- 月平均 = 実績が入力された月の金額合計 ÷ 実績入力月数（0円の月も1か月として扱う）
- 予測期間 = 今月から2030年3月まで（両端を含む）
- 予測額 = 現在残高 + 予測期間内の未記録月数 × 選択した月額
- 予測期間内に実績を入力した月は、その月の予定積立を除外するため二重計上しません。
- 予測期間より前の過去実績は現在残高に含まれます。2030年3月より後の記録も現在残高には含まれますが、将来予定額には加算しません。

## 6. データ引き継ぎ・安全性
- 匿名認証ではなくメールOTP / Magic Link認証を採用しています。同じメールアドレスでログインすれば、別端末でも同じユーザーIDのデータを取得できます。
- メールアドレスにアクセスできなくなるとログインできなくなるため、継続利用できるメールアドレスを使ってください。
- Supabaseのバックアップ機能も有効化・確認してください。
- RLSにより、認証済みユーザーは自分の `user_id` の行だけ操作できます。
- `config.js` の anon / publishable key はブラウザ公開を前提としたキーです。データ保護はRLSに依存します。service_role keyは使用しません。

## 注意
- Supabase無料枠は休止・容量・利用制限等の条件が変更されることがあります。重要なデータは定期バックアップしてください。
- Service Workerによる静的ファイルのキャッシュは行いますが、貯金データ自体はSupabaseに保存します。データの閲覧・更新にはネット接続が必要です。
- 最初の設定で `start_month` は初回ログイン月に設定されます。必要なら「設定」から変更してください。
