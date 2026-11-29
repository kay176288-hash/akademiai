import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyBbh3D0c8Vv4oJ4-iyzz1nK-TYbp4djxPI',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'axiom-campus.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'axiom-campus',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'axiom-campus.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '866196155948',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:866196155948:web:afd97812778c8f91cdab89',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-1FKSJ7VZ50',
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  // Fallback if Firestore was already initialized during HMR or restricted storage
  dbInstance = getFirestore(app);
}
export const db = dbInstance;

export const storage = getStorage(app);

// Guard Analytics so local dev/capture hosts and ad-blockers never fire external gtag requests
const isHostedOrigin =
  typeof window !== 'undefined' &&
  window.location.protocol === 'https:' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1';

export const analyticsPromise: Promise<Analytics | null> = isHostedOrigin
  ? isAnalyticsSupported()
      .then((supported) => (supported ? getAnalytics(app) : null))
      .catch(() => null)
  : Promise.resolve(null);
