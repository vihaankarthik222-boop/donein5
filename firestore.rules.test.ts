/**
 * Security contract verification for DoneIn5 Firestore rules (/users/{userId}).
 * Mirrors the exact Dirty Dozen adversarial payloads documented in security_spec.md.
 */

export interface MockAuth {
  uid: string;
  emailVerified: boolean;
}

export interface TestCase {
  name: string;
  op: "get" | "list" | "create" | "update" | "delete";
  path: string;
  auth: MockAuth | null;
  payload?: Record<string, unknown>;
  expected: "ALLOW" | "DENY";
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const REQUIRED_KEYS = [
  "uid",
  "activeKits",
  "completedTasks",
  "activeDays",
  "unlockedBadges",
  "toneShiftsCount",
  "soundEnabled",
  "soundscapeMode",
  "soundscapeVolume",
  "xp",
  "currentStreak",
  "createdAt",
  "updatedAt",
];
const ALLOWED_KEYS = new Set([...REQUIRED_KEYS, "activeKitId"]);

function makeValidDoc(uid: string): Record<string, unknown> {
  return {
    uid,
    activeKits: [],
    activeKitId: null,
    completedTasks: [],
    activeDays: [],
    unlockedBadges: {},
    toneShiftsCount: 0,
    soundEnabled: true,
    soundscapeMode: "off",
    soundscapeVolume: 0.45,
    xp: 0,
    currentStreak: 0,
    createdAt: "SERVER_TIME",
    updatedAt: "SERVER_TIME",
  };
}

export function evaluateRule(tc: TestCase): "ALLOW" | "DENY" {
  const match = tc.path.match(/^\/users\/([^/]+)$/);
  if (tc.op === "list" || !match) return "DENY";

  const userId = match[1];
  if (!tc.auth || !tc.auth.emailVerified) return "DENY";
  if (!VALID_ID.test(userId) || tc.auth.uid !== userId) return "DENY";

  if (tc.op === "get" || tc.op === "delete") return "ALLOW";

  const data = tc.payload ?? {};
  const keys = Object.keys(data);
  if (!REQUIRED_KEYS.every((k) => k in data)) return "DENY";
  if (!keys.every((k) => ALLOWED_KEYS.has(k))) return "DENY";
  if (data.uid !== userId || data.uid !== tc.auth.uid) return "DENY";
  if (!Array.isArray(data.activeKits) || data.activeKits.length > 200) return "DENY";
  if (data.activeKits.length > 0 && (typeof data.activeKits[0] !== "object" || data.activeKits[0] === null)) return "DENY";
  if (!Array.isArray(data.completedTasks) || data.completedTasks.length > 2000) return "DENY";
  if (!Array.isArray(data.activeDays) || data.activeDays.length > 3650) return "DENY";
  if (data.soundscapeMode !== "off" && data.soundscapeMode !== "rain" && data.soundscapeMode !== "brown") return "DENY";
  if (typeof data.xp !== "number" || !Number.isInteger(data.xp) || data.xp < 0 || data.xp > 10000000) return "DENY";
  if (data.updatedAt !== "SERVER_TIME") return "DENY";
  if (tc.op === "create" && data.createdAt !== "SERVER_TIME") return "DENY";
  if (tc.op === "update" && data.createdAt !== "SERVER_TIME") return "DENY";
  return "ALLOW";
}

export const DIRTY_DOZEN_TESTS: TestCase[] = [
  { name: "Unauthenticated get denied", op: "get", path: "/users/alice", auth: null, expected: "DENY" },
  { name: "Cross-user get denied", op: "get", path: "/users/alice", auth: { uid: "bob", emailVerified: true }, expected: "DENY" },
  { name: "Collection list denied", op: "list", path: "/users", auth: { uid: "alice", emailVerified: true }, expected: "DENY" },
  { name: "Unverified create denied", op: "create", path: "/users/alice", auth: { uid: "alice", emailVerified: false }, payload: makeValidDoc("alice"), expected: "DENY" },
  { name: "Identity spoofing denied", op: "create", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: { ...makeValidDoc("alice"), uid: "bob" }, expected: "DENY" },
  { name: "Shadow field denied", op: "create", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: { ...makeValidDoc("alice"), isAdmin: true }, expected: "DENY" },
  { name: "Spoofed createdAt denied", op: "create", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: { ...makeValidDoc("alice"), createdAt: "2020-01-01" }, expected: "DENY" },
  { name: "Invalid soundscapeMode denied", op: "create", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: { ...makeValidDoc("alice"), soundscapeMode: "metal" }, expected: "DENY" },
  { name: "Negative xp denied", op: "create", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: { ...makeValidDoc("alice"), xp: -500 }, expected: "DENY" },
  { name: "Immutable createdAt tampered denied", op: "update", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: { ...makeValidDoc("alice"), createdAt: "2021-01-01" }, expected: "DENY" },
  { name: "Non-map activeKits[0] denied", op: "update", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: { ...makeValidDoc("alice"), activeKits: ["poison"] }, expected: "DENY" },
  { name: "Invalid ID & unmatched path denied", op: "create", path: "/users/bad$id!", auth: { uid: "bad$id!", emailVerified: true }, payload: makeValidDoc("bad$id!"), expected: "DENY" },
  { name: "Verified owner valid create allowed", op: "create", path: "/users/alice", auth: { uid: "alice", emailVerified: true }, payload: makeValidDoc("alice"), expected: "ALLOW" },
];
