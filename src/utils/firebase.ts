// Firebase project "TELEMED" (telemed-9ab24), used for push notifications only.
// Values come from .env (VITE_FIREBASE_*; see .env.example). They are public
// identifiers that ship in the browser bundle, not secrets: the backend's service
// account key is the secret, and it lives only on the server. Analytics is
// deliberately not initialized.
const env = import.meta.env

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

// Web Push certificate (Firebase console → Project settings → Cloud Messaging)
export const firebaseVapidKey = env.VITE_FIREBASE_VAPID_KEY

// Without these, web push is skipped and the notification bell polls instead
export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.messagingSenderId && firebaseConfig.appId && firebaseVapidKey,
)
