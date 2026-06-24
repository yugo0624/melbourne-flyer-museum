# 一時的にイベントを書き込むためのFirestoreルール

サービスアカウントJSONを作れない場合、最初の動作確認だけこの方法を使います。

## 重要

このルールは一時的なものです。イベント取り込みが終わったら、必ず `firestore.rules` の読み取り専用ルールに戻してください。

## 2026年6月24日に使う一時ルール

Firebase Console の Firestore `ルール` タブで、次の内容を貼って `公開` します。

```js
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /flyers/{flyerId} {
      allow read: if true;
      allow write: if request.time < timestamp.date(2026, 6, 25);
    }
  }
}
```

これは「2026年6月25日 00:00 UTC までだけ書き込みを許可する」という意味です。
メルボルン時間では2026年6月25日午前10時までです。

## 取り込み後に戻すルール

取り込みが終わったら、すぐに次の内容へ戻して `公開` します。

```js
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {
    match /flyers/{flyerId} {
      allow read: if true;
      allow write: if false;
    }
  }
}
```
