import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { getAnalytics } from 'firebase/analytics';

// Firebase configuration from environment variables
// Create a .env file in the root directory with your Firebase credentials
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Validate that all required config values are present
if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  console.error('Firebase configuration is missing. Please check your .env file.');
  throw new Error('Firebase configuration error');
}

const schoolDemo = import.meta.env.DEV && firebaseConfig.projectId === 'demo-school-local';
const app = initializeApp(schoolDemo ? { projectId: firebaseConfig.projectId, apiKey: 'demo-key' } : firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
if (schoolDemo) {
  connectAuthEmulator(auth, 'http://127.0.0.1:19099');
  connectFirestoreEmulator(db, '127.0.0.1', 18080);
}
export const analytics = schoolDemo ? null : getAnalytics(app);
