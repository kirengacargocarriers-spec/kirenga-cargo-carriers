import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/constants';
import { auth, db, getFriendlyErrorMessage, googleProvider } from '../lib/firebase';
import type { UserAccount } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  account: UserAccount | null;
  loading: boolean;
  error: string | null;
  gmailAccessToken: string | null;
  gmailAccountEmail: string | null;
  clearError: () => void;
  loginWithGoogle: () => Promise<UserAccount | null>;
  loginWithEmail: (email: string, password: string) => Promise<UserAccount | null>;
  connectGmail: () => Promise<string>;
  clearGmailToken: () => void;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  refreshAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function resolveProtectedAccount(user: User): Promise<UserAccount | null> {
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const existing = { id: snap.id, ...(snap.data() as UserAccount) };
    // Best-effort lastLoginAt update (allowed by firestore.rules owner rule)
    updateDoc(userRef, { lastLoginAt: serverTimestamp(), updatedAt: serverTimestamp() }).catch(
      () => undefined
    );
    return existing;
  }

  // Account does not yet exist in /users; require verified email for provisioning
  if (!user.email || !user.emailVerified) {
    return null;
  }

  const normalizedEmail = user.email.toLowerCase();
  const displayName = (user.displayName || normalizedEmail.split('@')[0] || 'User').slice(0, 120);

  // Bootstrapped owner email check (enforced strictly server-side by firestore.rules!)
  if (normalizedEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    const newOwner: UserAccount = {
      uid: user.uid,
      email: user.email,
      displayName,
      role: 'super_admin',
      department: 'management',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, newOwner);
    const saved = await getDoc(userRef);
    return saved.exists() ? { id: saved.id, ...(saved.data() as UserAccount) } : newOwner;
  }

  // Check if an administrator issued a pending invite matching this verified email
  try {
    const inviteSnap = await getDocs(
      query(
        collection(db, 'user_invites'),
        where('email', '==', normalizedEmail),
        where('status', '==', 'pending'),
        limit(1)
      )
    );
    if (!inviteSnap.empty) {
      const inviteDoc = inviteSnap.docs[0];
      const invite = inviteDoc.data();
      const batch = writeBatch(db);
      const invitedUser: UserAccount = {
        uid: user.uid,
        email: user.email,
        displayName: (invite.displayName || displayName).slice(0, 120),
        role: invite.role,
        department: invite.department,
        status: 'active',
        permissions: Array.isArray(invite.permissions) ? invite.permissions.slice(0, 25) : [],
        inviteId: inviteDoc.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(userRef, invitedUser);
      batch.update(doc(db, 'user_invites', inviteDoc.id), { status: 'accepted' });
      await batch.commit();
      const saved = await getDoc(userRef);
      return saved.exists() ? { id: saved.id, ...(saved.data() as UserAccount) } : invitedUser;
    }
  } catch (err) {
    console.warn('Invite lookup skipped:', err);
  }

  // Default strictly to customer role (server rules block any self-elevation)
  const customerDoc: UserAccount = {
    uid: user.uid,
    email: user.email,
    displayName,
    role: 'customer',
    department: 'none',
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(userRef, customerDoc);
  const saved = await getDoc(userRef);
  return saved.exists() ? { id: saved.id, ...(saved.data() as UserAccount) } : customerDoc;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Strictly in-memory OAuth access token (never written to localStorage/sessionStorage)
  const [gmailAccessToken, setGmailAccessToken] = useState<string | null>(null);
  const [gmailAccountEmail, setGmailAccountEmail] = useState<string | null>(null);

  const clearGmailToken = useCallback(() => {
    setGmailAccessToken(null);
    setGmailAccountEmail(null);
  }, []);

  const loadAccount = useCallback(async (user: User | null) => {
    setFirebaseUser((prev) => {
      if (!user || (prev && prev.uid !== user.uid)) {
        setGmailAccessToken(null);
        setGmailAccountEmail(null);
      }
      return user;
    });
    if (!user) {
      setAccount(null);
      setGmailAccessToken(null);
      setGmailAccountEmail(null);
      setLoading(false);
      return;
    }
    try {
      const resolved = await resolveProtectedAccount(user);
      setAccount(resolved);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
      setAccount(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      void loadAccount(user);
    });
    return unsub;
  }, [loadAccount]);

  const loginWithGoogle = useCallback(async () => {
    setError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      if (oauthCred?.accessToken) {
        setGmailAccessToken(oauthCred.accessToken);
        setGmailAccountEmail(cred.user.email || null);
      }
      const resolved = await resolveProtectedAccount(cred.user);
      setFirebaseUser(cred.user);
      setAccount(resolved);
      return resolved;
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
      throw err;
    }
  }, []);

  const connectGmail = useCallback(async (): Promise<string> => {
    setError(null);
    try {
      const current = auth.currentUser;
      let cred;
      if (current) {
        const hasGoogle = current.providerData.some((p) => p.providerId === 'google.com');
        if (hasGoogle) {
          cred = await reauthenticateWithPopup(current, googleProvider);
        } else {
          try {
            cred = await linkWithPopup(current, googleProvider);
          } catch (linkErr: unknown) {
            const code = (linkErr as { code?: string })?.code || '';
            if (code === 'auth/provider-already-linked') {
              cred = await reauthenticateWithPopup(current, googleProvider);
            } else {
              throw linkErr;
            }
          }
        }
      } else {
        cred = await signInWithPopup(auth, googleProvider);
      }

      const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
      const token = oauthCred?.accessToken;
      if (!token) {
        throw new Error('Google did not return a Gmail access token. Please allow Gmail permissions and try again.');
      }
      setGmailAccessToken(token);
      setGmailAccountEmail(cred.user.email || null);
      return token;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/user-mismatch') {
        const msg = 'Please choose the same Google account you are currently signed in with to connect Gmail.';
        setError(msg);
        throw new Error(msg);
      }
      if (code === 'auth/credential-already-in-use') {
        const msg = 'That Google account is already linked to another login. Sign in directly with Google to use its Gmail inbox.';
        setError(msg);
        throw new Error(msg);
      }
      const friendly = getFriendlyErrorMessage(err);
      setError(friendly);
      throw new Error(friendly);
    }
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    setError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const resolved = await resolveProtectedAccount(cred.user);
      setFirebaseUser(cred.user);
      setAccount(resolved);
      return resolved;
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
      throw err;
    }
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    setError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
      throw err;
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    setError(null);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    setError(null);
    clearGmailToken();
    await signOut(auth);
    setAccount(null);
    setFirebaseUser(null);
  }, [clearGmailToken]);

  const refreshAccount = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await loadAccount(auth.currentUser);
  }, [loadAccount]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        account,
        loading,
        error,
        gmailAccessToken,
        gmailAccountEmail,
        clearError: () => setError(null),
        loginWithGoogle,
        loginWithEmail,
        connectGmail,
        clearGmailToken,
        requestPasswordReset,
        resendVerificationEmail,
        logout,
        refreshAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export async function updateOwnProfile(
  uid: string,
  updates: { displayName: string; phone?: string; companyName?: string }
): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    displayName: updates.displayName.trim().slice(0, 120),
    phone: (updates.phone || '').trim().slice(0, 40),
    companyName: (updates.companyName || '').trim().slice(0, 120),
    updatedAt: serverTimestamp(),
  });
}
