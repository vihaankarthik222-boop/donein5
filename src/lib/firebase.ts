import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import provisionedConfig from "../../firebase-applet-config.json";
import type { AuthUserProfile, CompletedTask, ExecutionKit, WorkspaceState } from "../types";
import { computeBadgeStats } from "./badges";

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function readEnv(key: keyof ImportMetaEnv): string {
  const value = import.meta.env[key];
  return typeof value === "string" ? value.trim() : "";
}

function isRealValue(value: string): boolean {
  if (!value) return false;
  const upper = value.toUpperCase();
  return !upper.startsWith("MY_") && !upper.startsWith("YOUR_") && value !== "placeholder";
}

const envConfig = {
  apiKey: readEnv("VITE_FIREBASE_API_KEY"),
  authDomain: readEnv("VITE_FIREBASE_AUTH_DOMAIN"),
  projectId: readEnv("VITE_FIREBASE_PROJECT_ID"),
  storageBucket: readEnv("VITE_FIREBASE_STORAGE_BUCKET"),
  messagingSenderId: readEnv("VITE_FIREBASE_MESSAGING_SENDER_ID"),
  appId: readEnv("VITE_FIREBASE_APP_ID"),
};

const hasEnvConfig = Boolean(
  isRealValue(envConfig.apiKey) &&
    isRealValue(envConfig.authDomain) &&
    isRealValue(envConfig.projectId) &&
    isRealValue(envConfig.appId),
);

const useProvisionedConfig =
  !hasEnvConfig &&
  isRealValue(provisionedConfig.apiKey) &&
  isRealValue(provisionedConfig.projectId) &&
  isRealValue(provisionedConfig.appId);

const firebaseConfig = hasEnvConfig
  ? envConfig
  : {
      apiKey: provisionedConfig.apiKey,
      authDomain: provisionedConfig.authDomain,
      projectId: provisionedConfig.projectId,
      storageBucket: provisionedConfig.storageBucket,
      messagingSenderId: provisionedConfig.messagingSenderId,
      appId: provisionedConfig.appId,
    };

const firestoreDatabaseId = useProvisionedConfig
  ? provisionedConfig.firestoreDatabaseId
  : undefined;

export const isFirebaseConfigured = hasEnvConfig || useProvisionedConfig;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let googleProvider: GoogleAuthProvider | null = null;
let connectionTested = false;

const existingCloudDocs = new Set<string>();

function ensureFirebase(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  provider: GoogleAuthProvider;
} | null {
  if (!isFirebaseConfigured) return null;
  if (appInstance && authInstance && dbInstance && googleProvider) {
    return { app: appInstance, auth: authInstance, db: dbInstance, provider: googleProvider };
  }
  try {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = firestoreDatabaseId
      ? getFirestore(appInstance, firestoreDatabaseId)
      : getFirestore(appInstance);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: "select_account" });

    if (!connectionTested) {
      connectionTested = true;
      void testConnection(dbInstance);
    }

    return { app: appInstance, auth: authInstance, db: dbInstance, provider: googleProvider };
  } catch {
    return null;
  }
}

async function testConnection(db: Firestore): Promise<void> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
    // Expected permission-denied on default-deny test/connection path is harmless.
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = authInstance?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function mapFirebaseUser(user: User): AuthUserProfile {
  return {
    uid: user.uid,
    displayName: user.displayName || user.email?.split("@")[0] || "Account",
    email: user.email || null,
    photoURL: user.photoURL || null,
  };
}

export function subscribeToAuth(callback: (user: AuthUserProfile | null) => void): () => void {
  const ctx = ensureFirebase();
  if (!ctx) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(ctx.auth, (user) => {
    callback(user ? mapFirebaseUser(user) : null);
  });
}

export async function signInWithGoogle(): Promise<AuthUserProfile> {
  const ctx = ensureFirebase();
  if (!ctx) {
    throw new Error(
      "Firebase is not configured yet. Add your VITE_FIREBASE_* keys to enable Google Sign-In.",
    );
  }
  const result = await signInWithPopup(ctx.auth, ctx.provider);
  return mapFirebaseUser(result.user);
}

export async function signOutUser(): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  existingCloudDocs.clear();
  await signOut(ctx.auth);
}

export function formatAuthError(error: unknown): string {
  const rawMessage = error instanceof Error ? error.message : "";
  if (rawMessage.startsWith("{")) {
    try {
      const parsed = JSON.parse(rawMessage) as Partial<FirestoreErrorInfo>;
      if (parsed.error && /permission/i.test(parsed.error)) {
        return "Cloud sync permission denied. Please verify you're signed in with a verified Google account.";
      }
      if (parsed.error && /quota/i.test(parsed.error)) {
        return "Daily cloud sync quota exceeded. Your work is still saved safely in this browser and resets tomorrow.";
      }
    } catch {
      // Fall through to standard mapping
    }
  }
  const code =
    error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : "";
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in window closed before finishing. Try again when ready.";
  }
  if (code === "auth/cancelled-popup-request") {
    return "A sign-in window is already open.";
  }
  if (code === "auth/popup-blocked") {
    return "Your browser blocked the sign-in popup. Please allow popups for this site and try again.";
  }
  if (code === "auth/unauthorized-domain") {
    return "This domain isn't allowlisted yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.";
  }
  if (code === "auth/network-request-failed") {
    return "Network error during Google Sign-In. Check your connection and try again.";
  }
  if (code === "permission-denied" || /insufficient permissions/i.test(rawMessage)) {
    return "Cloud sync permission denied. Make sure your users/{uid} security rules are deployed.";
  }
  if (rawMessage && !rawMessage.startsWith("{")) {
    return rawMessage;
  }
  return "Could not connect to Google Sign-In right now. You can keep using Guest Mode safely.";
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

interface CloudUserDoc {
  uid?: string;
  activeKits?: ExecutionKit[];
  activeKitId?: string | null;
  completedTasks?: CompletedTask[];
  activeDays?: string[];
  unlockedBadges?: Record<string, string>;
  toneShiftsCount?: number;
  soundEnabled?: boolean;
  soundscapeMode?: "off" | "rain" | "brown";
  soundscapeVolume?: number;
  xp?: number;
  currentStreak?: number;
}

export async function loadCloudWorkspace(uid: string): Promise<Partial<WorkspaceState> | null> {
  const ctx = ensureFirebase();
  if (!ctx) return null;
  const path = `users/${uid}`;
  try {
    const ref = doc(ctx.db, "users", uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      existingCloudDocs.delete(uid);
      return null;
    }
    existingCloudDocs.add(uid);
    const data = snap.data() as CloudUserDoc;
    return {
      activeKits: Array.isArray(data.activeKits) ? data.activeKits : [],
      activeKitId: typeof data.activeKitId === "string" ? data.activeKitId : null,
      completedTasks: Array.isArray(data.completedTasks) ? data.completedTasks : [],
      activeDays: Array.isArray(data.activeDays)
        ? data.activeDays.filter((d): d is string => typeof d === "string")
        : [],
      unlockedBadges:
        data.unlockedBadges && typeof data.unlockedBadges === "object" ? data.unlockedBadges : {},
      toneShiftsCount:
        typeof data.toneShiftsCount === "number" && Number.isFinite(data.toneShiftsCount)
          ? data.toneShiftsCount
          : 0,
      soundEnabled: typeof data.soundEnabled === "boolean" ? data.soundEnabled : undefined,
      soundscapeMode:
        data.soundscapeMode === "off" ||
        data.soundscapeMode === "rain" ||
        data.soundscapeMode === "brown"
          ? data.soundscapeMode
          : undefined,
      soundscapeVolume:
        typeof data.soundscapeVolume === "number" && Number.isFinite(data.soundscapeVolume)
          ? Math.max(0, Math.min(1, data.soundscapeVolume))
          : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudWorkspace(
  uid: string,
  workspace: WorkspaceState,
): Promise<string> {
  const ctx = ensureFirebase();
  if (!ctx) {
    throw new Error("Firebase is not configured.");
  }

  const activeKits = workspace.activeKits.slice(0, 200);
  const completedTasks = workspace.completedTasks.slice(0, 2000);
  const activeDays = Array.from(new Set(workspace.activeDays)).sort().slice(0, 3650);
  const badgeEntries = Object.entries(workspace.unlockedBadges).slice(0, 100);
  const unlockedBadges = Object.fromEntries(badgeEntries);
  const stats = computeBadgeStats(completedTasks, activeDays, workspace.toneShiftsCount);
  const activeKitId =
    typeof workspace.activeKitId === "string" && workspace.activeKitId.length <= 128
      ? workspace.activeKitId
      : null;

  const rawVolume = Number(workspace.soundscapeVolume);
  const safeVolume = Number.isFinite(rawVolume) ? Math.max(0, Math.min(1, rawVolume)) : 0.45;

  const baseFields = stripUndefined({
    activeKits,
    activeKitId,
    completedTasks,
    activeDays,
    unlockedBadges,
    toneShiftsCount: Math.max(0, Math.min(1000000, Math.floor(workspace.toneShiftsCount))),
    soundEnabled: Boolean(workspace.soundEnabled),
    soundscapeMode:
      workspace.soundscapeMode === "rain" || workspace.soundscapeMode === "brown"
        ? workspace.soundscapeMode
        : "off",
    soundscapeVolume: safeVolume,
    xp: Math.max(0, Math.min(10000000, completedTasks.length * 50)),
    currentStreak: Math.max(0, Math.min(36500, Math.floor(stats.currentStreak))),
  });

  const path = `users/${uid}`;
  const ref = doc(ctx.db, "users", uid);
  const isCreate = !existingCloudDocs.has(uid);

  try {
    if (isCreate) {
      await setDoc(ref, {
        uid,
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      existingCloudDocs.add(uid);
    } else {
      try {
        await updateDoc(ref, {
          ...baseFields,
          updatedAt: serverTimestamp(),
        });
      } catch (updateError) {
        const code =
          updateError && typeof updateError === "object" && "code" in updateError
            ? String((updateError as { code?: unknown }).code)
            : "";
        if (code === "not-found") {
          await setDoc(ref, {
            uid,
            ...baseFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          existingCloudDocs.add(uid);
        } else {
          throw updateError;
        }
      }
    }
    return new Date().toISOString();
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

/**
 * Losslessly merges a guest's localStorage workspace with their Firestore users/{uid} document.
 * Tasks, completed wins, streak days, XP (derived from completed tasks), and badges are unioned.
 */
export function mergeWorkspaces(
  local: WorkspaceState,
  cloud: Partial<WorkspaceState> | null,
): WorkspaceState {
  if (!cloud) return local;

  const kitMap = new Map<string, ExecutionKit>();
  for (const kit of cloud.activeKits ?? []) {
    if (kit && typeof kit.id === "string") kitMap.set(kit.id, kit);
  }
  for (const kit of local.activeKits) {
    if (kit && typeof kit.id === "string") kitMap.set(kit.id, kit);
  }
  const mergedActiveKits = Array.from(kitMap.values())
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 200);

  const winMap = new Map<string, CompletedTask>();
  for (const win of cloud.completedTasks ?? []) {
    if (win && typeof win.id === "string") winMap.set(win.id, win);
  }
  for (const win of local.completedTasks) {
    if (win && typeof win.id === "string") winMap.set(win.id, win);
  }
  const mergedCompleted = Array.from(winMap.values())
    .sort((a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime())
    .slice(0, 2000);

  const daySet = new Set<string>([
    ...(cloud.activeDays ?? []),
    ...local.activeDays,
    ...mergedCompleted.map((w) => w.completed_day).filter(Boolean),
  ]);
  const mergedActiveDays = Array.from(daySet).sort().slice(0, 3650);

  const mergedBadges: Record<string, string> = { ...(cloud.unlockedBadges ?? {}) };
  for (const [badgeId, timestamp] of Object.entries(local.unlockedBadges)) {
    const existing = mergedBadges[badgeId];
    if (!existing || new Date(timestamp).getTime() < new Date(existing).getTime()) {
      mergedBadges[badgeId] = timestamp;
    }
  }

  const preferredActiveId =
    local.activeKitId && mergedActiveKits.some((k) => k.id === local.activeKitId)
      ? local.activeKitId
      : cloud.activeKitId && mergedActiveKits.some((k) => k.id === cloud.activeKitId)
        ? cloud.activeKitId
        : (mergedActiveKits[0]?.id ?? null);

  return {
    activeKits: mergedActiveKits,
    activeKitId: preferredActiveId,
    completedTasks: mergedCompleted,
    activeDays: mergedActiveDays,
    unlockedBadges: mergedBadges,
    toneShiftsCount: Math.max(local.toneShiftsCount, cloud.toneShiftsCount ?? 0),
    soundEnabled: local.soundEnabled,
    soundscapeMode: local.soundscapeMode,
    soundscapeVolume: local.soundscapeVolume,
    clientId: local.clientId,
  };
}
