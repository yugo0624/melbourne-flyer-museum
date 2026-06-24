# Melbourne Flyer Museum をWeb公開する手順

このプロジェクトは Expo で作られているため、同じコードからWebサイト版を出力できます。

## 1. Firebase設定を入れる

`firebaseConfig.js` の `YOUR_...` になっている値を、FirebaseコンソールのWebアプリ設定に表示される値へ置き換えます。

この設定値自体は秘密情報ではありません。書き込み禁止などの保護は `firestore.rules` で行います。

## 2. ローカルで表示確認する

```bash
npm install
npm run web
```

ブラウザで表示され、Firestoreの `flyers` コレクションからイベントが読み込まれればOKです。

## 3. Vercelで公開する

1. GitHubにこのプロジェクトをアップロードします。
2. Vercelで「Add New Project」からGitHubリポジトリを選びます。
3. Framework Preset は `Other` または Expo を選びます。
4. Build Command に以下を設定します。

```bash
npx expo export --platform web
```

5. Output Directory に以下を設定します。

```bash
dist
```

6. Deployを実行します。

## 4. イベント自動更新を使う場合

GitHub Actionsで自動収集するには、GitHub Secretsに以下の2つを登録します。

- `TICKETMASTER_API_KEY`
- `FIREBASE_SERVICE_ACCOUNT_JSON`

詳しい手順は `イベント自動収集_セットアップガイド.md` を見てください。
