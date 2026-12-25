import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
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
import type { CustomerNotificationPreferences, OperatingCountry, UserAccount } from '../types';

export interface CustomerRegistrationInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country: OperatingCountry;
  city: string;
  address: string;
  password: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  marketingConsent: boolean;
}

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
  registerCustomer: (input: CustomerRegistrationInput) => Promise<UserAccount>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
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
    // If verified customer has a customers/{uid} record in pending_verification, sync it to active
    if (existing.role === 'customer' && user.emailVerified && existing.status === 'active') {
      const custRef = doc(db, 'customers', user.uid);
      getDoc(custRef)
        .then((cSnap) => {
          if (cSnap.exists()) {
            const cData = cSnap.data();
            if (cData.status === 'active' && (cData.emailVerified !== true || cData.accountStatus === 'pending_verification')) {
              return updateDoc(custRef, {
                emailVerified: true,
                accountStatus: 'active',
                updatedAt: serverTimestamp(),
              });
            }
          }
          return undefined;
        })
        .catch(() => undefined);
    }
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

  const registerCustomer = useCallback(async (input: CustomerRegistrationInput): Promise<UserAccount> => {
    setError(null);
    const valRes = await fetch('/api/customer/validate-registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone,
        country: input.country,
        city: input.city,
        address: input.address,
        termsAccepted: input.termsAccepted,
        privacyAccepted: input.privacyAccepted,
        marketingConsent: input.marketingConsent,
      }),
    });
    const valData = (await valRes.json().catch(() => ({}))) as {
      error?: string;
      normalized?: {
        firstName: string;
        lastName: string;
        fullName: string;
        email: string;
        phone: string;
        country: OperatingCountry;
        city: string;
        address: string;
        termsAccepted: boolean;
        privacyAccepted: boolean;
        marketingConsent: boolean;
      };
    };
    if (!valRes.ok || !valData.normalized) {
      const msg = valData.error || 'Please check your registration details and try again.';
      setError(msg);
      throw new Error(msg);
    }

    const norm = valData.normalized;
    try {
      const cred = await createUserWithEmailAndPassword(auth, norm.email, input.password);
      await updateProfile(cred.user, { displayName: norm.fullName }).catch(() => undefined);
      // Force fresh token claim so Firestore rules recognize the new UID/email immediately
      await cred.user.getIdToken(true);

      const userRef = doc(db, 'users', cred.user.uid);
      const customerRef = doc(db, 'customers', cred.user.uid);
      const customerId = `CUST-${cred.user.uid.slice(0, 8).toUpperCase()}`;

      // Protected customer role ONLY — never accepts role input from the client form.
      const newUserAccount: UserAccount = {
        uid: cred.user.uid,
        email: norm.email,
        displayName: norm.fullName,
        phone: norm.phone,
        role: 'customer',
        department: 'none',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(userRef, newUserAccount);
      batch.set(customerRef, {
        uid: cred.user.uid,
        customerId,
        ownerUid: cred.user.uid,
        firstName: norm.firstName,
        lastName: norm.lastName,
        fullName: norm.fullName,
        email: norm.email,
        phone: norm.phone,
        country: norm.country,
        city: norm.city,
        address: norm.address,
        status: 'active',
        accountStatus: 'pending_verification',
        emailVerified: false,
        notificationPreferences: {
          emailUpdates: true,
          shipmentAlerts: true,
          invoiceAlerts: true,
          marketing: norm.marketingConsent,
        },
        marketingConsent: norm.marketingConsent,
        termsAccepted: true,
        privacyAccepted: true,
        consentTimestamp: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      // Send Firebase email verification
      await sendEmailVerification(cred.user).catch((mailErr) => {
        console.warn('Email verification dispatch warning:', mailErr);
      });

      setFirebaseUser(cred.user);
      const savedSnap = await getDoc(userRef);
      const resolved = savedSnap.exists()
        ? { id: savedSnap.id, ...(savedSnap.data() as UserAccount) }
        : newUserAccount;
      setAccount(resolved);
      return resolved;
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setError(msg);
      throw err;
    }
  }, []);

  const changeOwnPassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('You must be signed in with an email/password account to change your password.');
    }
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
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
        registerCustomer,
        changeOwnPassword,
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
  updates: {
    displayName: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    companyName?: string;
    country?: OperatingCountry;
    city?: string;
    address?: string;
    notificationPreferences?: CustomerNotificationPreferences;
    marketingConsent?: boolean;
  }
): Promise<void> {
  const displayName = updates.displayName.trim().slice(0, 120);
  const phone = (updates.phone || '').trim().slice(0, 40);
  const companyName = (updates.companyName || '').trim().slice(0, 120);

  await updateDoc(doc(db, 'users', uid), {
    displayName,
    phone,
    companyName,
    updatedAt: serverTimestamp(),
  });

  const custRef = doc(db, 'customers', uid);
  const cSnap = await getDoc(custRef).catch(() => null);
  if (cSnap && cSnap.exists()) {
    const patch: Record<string, unknown> = {
      fullName: displayName,
      phone,
      companyName,
      updatedAt: serverTimestamp(),
    };
    if (updates.firstName !== undefined) patch.firstName = updates.firstName.trim().slice(0, 80);
    if (updates.lastName !== undefined) patch.lastName = updates.lastName.trim().slice(0, 80);
    if (updates.country) patch.country = updates.country;
    if (updates.city !== undefined) patch.city = updates.city.trim().slice(0, 80);
    if (updates.address !== undefined) patch.address = updates.address.trim().slice(0, 240);
    if (updates.notificationPreferences) patch.notificationPreferences = updates.notificationPreferences;
    if (typeof updates.marketingConsent === 'boolean') patch.marketingConsent = updates.marketingConsent;
    await updateDoc(custRef, patch);
  } else if (auth.currentUser?.email) {
    // Backfill customer profile doc if the customer originally signed in via Google SSO
    await setDoc(custRef, {
      uid,
      customerId: `CUST-${uid.slice(0, 8).toUpperCase()}`,
      ownerUid: uid,
      firstName: (updates.firstName || displayName.split(/\s+/)[0] || displayName).slice(0, 80),
      lastName: (updates.lastName || displayName.split(/\s+/).slice(1).join(' ') || '').slice(0, 80),
      fullName: displayName,
      companyName,
      email: auth.currentUser.email.toLowerCase(),
      phone,
      country: updates.country || 'Kenya',
      city: (updates.city || '').trim().slice(0, 80),
      address: (updates.address || '').trim().slice(0, 240),
      status: 'active',
      accountStatus: auth.currentUser.emailVerified ? 'active' : 'pending_verification',
      emailVerified: Boolean(auth.currentUser.emailVerified),
      ...(updates.notificationPreferences ? { notificationPreferences: updates.notificationPreferences } : {}),
      ...(typeof updates.marketingConsent === 'boolean' ? { marketingConsent: updates.marketingConsent } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}
