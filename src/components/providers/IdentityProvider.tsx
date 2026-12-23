"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  onAuthStateChanged,
  signInAnonymously,
  linkWithPopup,
  signInWithCredential,
  signInWithPopup,
  signOut,
  GoogleAuthProvider,
  GithubAuthProvider,
  type User,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import {
  getFirebaseAuth,
  getFirestoreDb,
  googleProvider,
  githubProvider,
} from "@/lib/firebase/client";
import { isFirebaseClientConfigured } from "@/lib/env";
import { detectDeviceLabel } from "@/lib/utils/device";
import { generateDefaultNickname } from "@/lib/utils/room-code";
import type { AuthProviderType, AvatarType, SoraUser } from "@/lib/types/sora";

interface IdentityContextValue {
  firebaseUser: User | null;
  profile: SoraUser | null;
  deviceLabel: string;
  loading: boolean;
  authError: string | null;
  firebaseConfigured: boolean;
  showProfileModal: boolean;
  setShowProfileModal: (open: boolean) => void;
  updateProfile: (patch: {
    nickname?: string;
    avatarType?: AvatarType;
    avatarValue?: string;
    accentColor?: string;
  }) => Promise<void>;
  toggleBookmark: (roomCode: string) => Promise<void>;
  linkProvider: (provider: "google" | "github") => Promise<void>;
  signOutToGuest: () => Promise<void>;
  getIdToken: () => Promise<string>;
}

const IdentityContext = createContext<IdentityContextValue>({
  firebaseUser: null,
  profile: null,
  deviceLabel: "Browser",
  loading: true,
  authError: null,
  firebaseConfigured: false,
  showProfileModal: false,
  setShowProfileModal: () => {},
  updateProfile: async () => {},
  toggleBookmark: async () => {},
  linkProvider: async () => {},
  signOutToGuest: async () => {},
  getIdToken: async () => "",
});

const PROFILE_STORAGE_KEY = "sora-local-profile";

export function IdentityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<SoraUser | null>(null);
  const [deviceLabel, setDeviceLabel] = useState("Browser");
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const firebaseConfigured = isFirebaseClientConfigured();

  useEffect(() => {
    setDeviceLabel(detectDeviceLabel());
  }, []);

  useEffect(() => {
    if (!firebaseConfigured) {
      // Offline / unconfigured preview fallback
      const now = Date.now();
      setProfile({
        uid: "local-preview",
        nickname: generateDefaultNickname(),
        avatarType: "crest",
        avatarValue: "crest-1",
        accentColor: "#38BDF8",
        authProvider: "anonymous",
        bookmarkedRoomCodes: [],
        mySkyRoomCode: null,
        createdAt: now,
        updatedAt: now,
      });
      setLoading(false);
      return;
    }

    const auth = getFirebaseAuth();
    const db = getFirestoreDb();

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          console.error("[Sora Auth] Anonymous sign-in failed:", err);
          const msg =
            err instanceof Error
              ? err.message
              : "Anonymous sign-in failed. Enable Anonymous Auth in Firebase Console.";
          setAuthError(msg);
          setLoading(false);
        }
        return;
      }

      setFirebaseUser(user);

      try {
        const userRef = doc(db, "users", user.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          const data = snap.data() as SoraUser;
          setProfile(data);
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(data));
        } else {
          let cached: Partial<SoraUser> = {};
          try {
            const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
            if (raw) cached = JSON.parse(raw);
          } catch {
            // ignore
          }

          const providerData = user.providerData[0]?.providerId;
          const authProvider: AuthProviderType =
            providerData === "google.com"
              ? "google"
              : providerData === "github.com"
              ? "github"
              : "anonymous";

          const now = Date.now();
          const newProfile: SoraUser = {
            uid: user.uid,
            nickname:
              user.displayName || cached.nickname || generateDefaultNickname(),
            avatarType: cached.avatarType ?? "crest",
            avatarValue: cached.avatarValue ?? "crest-1",
            accentColor: cached.accentColor ?? "#38BDF8",
            authProvider,
            bookmarkedRoomCodes: cached.bookmarkedRoomCodes ?? [],
            mySkyRoomCode: null,
            createdAt: now,
            updatedAt: now,
          };

          await setDoc(userRef, newProfile);
          setProfile(newProfile);
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(newProfile));

          if (!localStorage.getItem("sora-onboarded")) {
            localStorage.setItem("sora-onboarded", "1");
            setShowProfileModal(true);
          }
        }
      } catch (err) {
        console.error("[Sora Profile] Load error:", err);
        const msg = err instanceof Error ? err.message : "Firestore profile error";
        setAuthError(msg);
        const now = Date.now();
        setProfile({
          uid: user.uid,
          nickname: user.displayName || generateDefaultNickname(),
          avatarType: "crest",
          avatarValue: "crest-1",
          accentColor: "#38BDF8",
          authProvider: "anonymous",
          bookmarkedRoomCodes: [],
          mySkyRoomCode: null,
          createdAt: now,
          updatedAt: now,
        });
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [firebaseConfigured]);

  const updateProfile = useCallback(
    async (patch: {
      nickname?: string;
      avatarType?: AvatarType;
      avatarValue?: string;
      accentColor?: string;
    }) => {
      if (!profile) return;
      const next: SoraUser = {
        ...profile,
        ...patch,
        updatedAt: Date.now(),
      };
      setProfile(next);
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
      if (firebaseConfigured && firebaseUser) {
        const db = getFirestoreDb();
        await setDoc(doc(db, "users", firebaseUser.uid), next, { merge: true });
      }
    },
    [firebaseConfigured, firebaseUser, profile]
  );

  const toggleBookmark = useCallback(
    async (roomCode: string) => {
      if (!profile) return;
      const exists = profile.bookmarkedRoomCodes.includes(roomCode);
      const bookmarkedRoomCodes = exists
        ? profile.bookmarkedRoomCodes.filter((c) => c !== roomCode)
        : [roomCode, ...profile.bookmarkedRoomCodes].slice(0, 30);

      const next: SoraUser = {
        ...profile,
        bookmarkedRoomCodes,
        updatedAt: Date.now(),
      };
      setProfile(next);
      if (firebaseConfigured && firebaseUser) {
        const db = getFirestoreDb();
        await setDoc(
          doc(db, "users", firebaseUser.uid),
          { bookmarkedRoomCodes, updatedAt: next.updatedAt },
          { merge: true }
        );
      }
    },
    [firebaseConfigured, firebaseUser, profile]
  );

  const linkProvider = useCallback(
    async (providerName: "google" | "github") => {
      if (!firebaseConfigured) return;
      const auth = getFirebaseAuth();
      const user = auth.currentUser;
      if (!user) return;
      const provider =
        providerName === "google" ? googleProvider : githubProvider;

      try {
        await linkWithPopup(user, provider);
        const db = getFirestoreDb();
        await setDoc(
          doc(db, "users", user.uid),
          { authProvider: providerName, updatedAt: Date.now() },
          { merge: true }
        );
        setProfile((p) => (p ? { ...p, authProvider: providerName } : p));
      } catch (err: unknown) {
        const fbErr = err as {
          code?: string;
          customData?: { _tokenResponse?: unknown };
        };
        if (fbErr.code === "auth/credential-already-in-use") {
          const cred =
            providerName === "google"
              ? GoogleAuthProvider.credentialFromError(
                  err as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]
                )
              : GithubAuthProvider.credentialFromError(
                  err as Parameters<typeof GithubAuthProvider.credentialFromError>[0]
                );
          if (cred) {
            await signInWithCredential(auth, cred);
          } else {
            await signInWithPopup(auth, provider);
          }
          return;
        }
        throw err;
      }
    },
    [firebaseConfigured]
  );

  const signOutToGuest = useCallback(async () => {
    if (!firebaseConfigured) return;
    const auth = getFirebaseAuth();
    await signOut(auth);
  }, [firebaseConfigured]);

  const getIdToken = useCallback(async () => {
    if (!firebaseConfigured) return "";
    const auth = getFirebaseAuth();
    const user = auth.currentUser;
    if (!user) return "";
    return user.getIdToken();
  }, [firebaseConfigured]);

  return (
    <IdentityContext.Provider
      value={{
        firebaseUser,
        profile,
        deviceLabel,
        loading,
        authError,
        firebaseConfigured,
        showProfileModal,
        setShowProfileModal,
        updateProfile,
        toggleBookmark,
        linkProvider,
        signOutToGuest,
        getIdToken,
      }}
    >
      {children}
    </IdentityContext.Provider>
  );
}

export function useIdentity() {
  return useContext(IdentityContext);
}
