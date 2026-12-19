import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export interface GoogleGateAccount {
  idToken: string;
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

/**
 * Authenticates the operator via Firebase Auth Google Sign-In popup (iframe-safe)
 * and returns the signed Firebase ID token for server-side verification.
 */
export async function signInWithGoogleGate(): Promise<GoogleGateAccount> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  const user = result.user;
  const idToken = await user.getIdToken();

  if (!user.email || !idToken) {
    throw new Error('Google sign-in completed without a verified identity token.');
  }

  return {
    idToken,
    uid: user.uid,
    email: user.email,
    displayName: user.displayName || user.email.split('@')[0] || 'Google Operator',
    photoURL: user.photoURL || undefined,
  };
}

export async function signOutGoogleGate(): Promise<void> {
  await signOut(auth);
}
