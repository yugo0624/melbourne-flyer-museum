import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// ここの値は、Firebaseコンソール（https://console.firebase.google.com/）で
// プロジェクトを作成した後、「プロジェクトの設定」→「マイアプリ」→ウェブアプリを
// 追加すると表示される「firebaseConfig」をそのままコピーして貼り替えてください。
//
// これらの値は「公開されても問題のない」設定情報です(秘密のAPIキーではありません)。
// アクセス制限はこの値ではなく firestore.rules の方で行います。
const firebaseConfig = {
  apiKey: 'AIzaSyC2pM8oLwdwBW8vhOZkiAuCb-OjcJQNRLw',
  authDomain: 'melbourne-flyer-museum.firebaseapp.com',
  projectId: 'melbourne-flyer-museum',
  storageBucket: 'melbourne-flyer-museum.firebasestorage.app',
  messagingSenderId: '531588525205',
  appId: '1:531588525205:web:14555e5a4c2323ab303f9c',
  measurementId: 'G-Q9M8CXGKLK',
};

// Expoのリロード時に複数回初期化されるのを防ぐ
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app);
