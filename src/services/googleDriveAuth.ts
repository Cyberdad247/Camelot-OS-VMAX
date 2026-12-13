import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

/**
 * Exact Google Drive OAuth scopes configured for Camelot-OS.
 * Kept in strict sync with the applet's OAuth client configuration.
 */
export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

export interface GoogleDriveUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Strictly in-memory OAuth access token cache — never written to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;

function mapFirebaseUser(user: User | null): GoogleDriveUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
  };
}

export function getGoogleDriveAccessToken(): string | null {
  if (!cachedAccessToken) return null;
  if (cachedTokenExpiresAt > 0 && Date.now() >= cachedTokenExpiresAt) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    return null;
  }
  return cachedAccessToken;
}

export function clearGoogleDriveAccessToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
}

export function getCurrentGoogleDriveUser(): GoogleDriveUser | null {
  return mapFirebaseUser(auth.currentUser);
}

/**
 * Subscribe to Firebase Auth state changes.
 * Automatically clears any cached OAuth access token whenever the user signs out.
 */
export function initGoogleDriveAuth(
  onUserChange: (user: GoogleDriveUser | null, hasAccessToken: boolean) => void,
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      clearGoogleDriveAccessToken();
      onUserChange(null, false);
      return;
    }
    onUserChange(mapFirebaseUser(user), Boolean(getGoogleDriveAccessToken()));
  });
}

/**
 * Initiates client-side Google OAuth sign-in via Firebase Auth popup with all configured Drive scopes.
 */
export async function googleDriveSignIn(): Promise<{
  user: GoogleDriveUser;
  accessToken: string;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent select_account' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;

  if (!accessToken) {
    throw new Error(
      'Google sign-in completed, but no Google Drive access token was returned. Please try again and grant Drive access.',
    );
  }

  cachedAccessToken = accessToken;
  // Standard Google OAuth access tokens expire in ~3600s; refresh slightly earlier (50m).
  cachedTokenExpiresAt = Date.now() + 50 * 60 * 1000;

  return {
    user: {
      uid: result.user.uid,
      displayName: result.user.displayName,
      email: result.user.email,
      photoURL: result.user.photoURL,
    },
    accessToken,
  };
}

export async function googleDriveLogout(): Promise<void> {
  clearGoogleDriveAccessToken();
  await signOut(auth);
}
