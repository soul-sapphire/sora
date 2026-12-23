import { z } from "zod";

export const AVATAR_TYPES = ["preset", "crest", "upload"] as const;
export type AvatarType = (typeof AVATAR_TYPES)[number];

export const AUTH_PROVIDERS = ["anonymous", "google", "github"] as const;
export type AuthProviderType = (typeof AUTH_PROVIDERS)[number];

export const ROOM_VISIBILITIES = ["public", "private", "personal"] as const;
export type RoomVisibility = (typeof ROOM_VISIBILITIES)[number];

export const ROOM_TAGS = [
  "General",
  "Gaming Clips",
  "Study Pack",
  "Design Assets",
] as const;
export type RoomTag = (typeof ROOM_TAGS)[number];

export const FILE_CATEGORIES = [
  "image",
  "video",
  "audio",
  "pdf",
  "code",
  "archive",
  "document",
  "other",
] as const;
export type FileCategory = (typeof FILE_CATEGORIES)[number];

export const TRANSFER_MODES = ["cloud", "p2p"] as const;
export type TransferMode = (typeof TRANSFER_MODES)[number];

export const UPLOAD_STATUSES = [
  "pending",
  "uploading",
  "ready",
  "expired",
  "wiped",
  "failed",
] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];

export const MEMBER_ROLES = ["host", "member"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const MEMBER_STATUSES = ["approved", "pending", "kicked"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const HISTORY_EVENT_TYPES = [
  "upload",
  "download",
  "join",
  "leave",
  "pin",
  "unpin",
  "delete",
  "burn_wiped",
  "bounty_created",
  "bounty_fulfilled",
  "failed_transfer",
  "room_locked",
  "password_rotated",
  "member_kicked",
  "note_posted",
] as const;
export type HistoryEventType = (typeof HISTORY_EVENT_TYPES)[number];

export const SIGNAL_TYPES = [
  "offer",
  "answer",
  "ice",
  "p2p_file_offer",
  "p2p_file_accept",
  "p2p_file_decline",
  "watch_reaction",
] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

export interface SoraUser {
  uid: string;
  nickname: string;
  avatarType: AvatarType;
  avatarValue: string;
  accentColor: string;
  authProvider: AuthProviderType;
  bookmarkedRoomCodes: string[];
  mySkyRoomCode: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface RoomRules {
  allowUpload: boolean;
  viewOnly: boolean;
  requireApproval: boolean;
  locked: boolean;
}

export interface RoomStats {
  fileCount: number;
  totalBytes: number;
  activeMemberCount: number;
}

export interface WatchPartyState {
  activeFileId: string | null;
  isPlaying: boolean;
  currentTime: number;
  playbackRate: number;
  hostUid: string | null;
  updatedAt: number;
}

export interface SoraRoom {
  code: string;
  name: string;
  description: string;
  tags: string[];
  visibility: RoomVisibility;
  creatorUid: string;
  creatorName: string;
  creatorAvatar: string;
  createdAt: number;
  expiresAt: number | null;
  isPasswordProtected: boolean;
  authSalt: string | null;
  isE2EE: boolean;
  encSalt: string | null;
  keyVersion: number;
  rules: RoomRules;
  stats: RoomStats;
  watchParty: WatchPartyState;
}

export interface SoraMember {
  uid: string;
  nickname: string;
  avatarType: AvatarType;
  avatarValue: string;
  accentColor: string;
  deviceLabel: string;
  role: MemberRole;
  status: MemberStatus;
  keyVersionVerified: number;
  joinedAt: number;
  lastSeenAt: number;
}

export interface SoraFile {
  id: string;
  name: string;
  relativePath: string | null;
  folderBatchId: string | null;
  folderRootName: string | null;
  size: number;
  mimeType: string;
  category: FileCategory;
  contentHash: string;
  transferMode: TransferMode;
  storageKey: string | null;
  uploadStatus: UploadStatus;
  senderUid: string;
  senderName: string;
  senderAvatar: string;
  senderAccent: string;
  senderDevice: string;
  createdAt: number;
  isEncrypted: boolean;
  keyVersion: number | null;
  chunkSize: number | null;
  originalMimeType: string;
  expiresAt: number | null;
  maxDownloads: number | null;
  downloadCount: number;
  burnRedacted: boolean;
  claimedByName: string | null;
  claimedAt: number | null;
  pendingDeleteAfter?: number | null;
  pinned: boolean;
  reactions: Record<string, string[]>;
  bountyId: string | null;
}

export interface SoraBounty {
  id: string;
  title: string;
  notes: string;
  requestedByUid: string;
  requestedByName: string;
  createdAt: number;
  status: "open" | "fulfilled";
  fulfilledFileId: string | null;
  fulfilledByName: string | null;
  fulfilledAt: number | null;
}

export interface SoraScratchpadNote {
  id: string;
  kind: "text" | "link" | "code";
  language: string | null;
  content: string;
  authorUid: string;
  authorName: string;
  authorAccent: string;
  authorDevice: string;
  pinned: boolean;
  createdAt: number;
}

export interface SoraHistoryEvent {
  id: string;
  type: HistoryEventType;
  actorUid: string;
  actorName: string;
  actorAvatar: string;
  actorAccent: string;
  actorDevice: string;
  targetName: string | null;
  fileId: string | null;
  sizeBytes: number | null;
  transferMode: TransferMode | null;
  summary: string;
  createdAt: number;
}

export interface SoraSignal {
  id?: string;
  fromUid: string;
  toUid: string;
  type: SignalType;
  payload: string;
  createdAt: number;
}

export interface PresenceActiveTransfer {
  fileName: string;
  direction: "up" | "down";
  progress: number;
  speedBps: number;
  targetUid: string | null;
  mode: TransferMode;
}

export interface SoraPresence {
  uid: string;
  nickname: string;
  avatarValue: string;
  avatarType: AvatarType;
  accentColor: string;
  deviceLabel: string;
  online: boolean;
  lastChanged: number;
  activeTransfer: PresenceActiveTransfer | null;
  localCandidateSubnet: string | null;
}

// ============================================================================
// Zod Schemas for API Validation
// ============================================================================

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{4,20}$/, "Invalid Sky code format");

export const expiryPresetSchema = z.enum(["1h", "24h", "7d", "never"]);
export type ExpiryPreset = z.infer<typeof expiryPresetSchema>;

export const createRoomBodySchema = z.object({
  code: roomCodeSchema.optional(),
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(240).default(""),
  tags: z.array(z.string().trim().min(1).max(24)).max(5).default(["General"]),
  visibility: z.enum(["public", "private", "personal"]),
  expiryPreset: expiryPresetSchema.default("24h"),
  isPasswordProtected: z.boolean().default(false),
  authSalt: z.string().min(8).max(128).nullable().default(null),
  authKey: z.string().min(16).max(256).nullable().default(null),
  isE2EE: z.boolean().default(false),
  encSalt: z.string().min(8).max(128).nullable().default(null),
  requireApproval: z.boolean().default(false),
  nickname: z.string().trim().min(1).max(32),
  avatarType: z.enum(AVATAR_TYPES).default("crest"),
  avatarValue: z.string().max(90000).default("crest-1"),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#38BDF8"),
  deviceLabel: z.string().trim().min(1).max(48).default("Browser"),
});

export const joinRoomBodySchema = z.object({
  roomCode: roomCodeSchema,
  authKey: z.string().min(16).max(256).nullable().optional(),
  pairingToken: z.string().min(16).max(256).nullable().optional(),
  nickname: z.string().trim().min(1).max(32),
  avatarType: z.enum(AVATAR_TYPES).default("crest"),
  avatarValue: z.string().max(90000).default("crest-1"),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#38BDF8"),
  deviceLabel: z.string().trim().min(1).max(48).default("Browser"),
});

export const rotatePasswordBodySchema = z.object({
  roomCode: roomCodeSchema,
  isPasswordProtected: z.boolean(),
  authSalt: z.string().min(8).max(128).nullable(),
  authKey: z.string().min(16).max(256).nullable(),
  isE2EE: z.boolean().optional(),
  encSalt: z.string().min(8).max(128).nullable().optional(),
  wipeEncryptedFiles: z.boolean().default(false),
});

export const wipeRoomBodySchema = z.object({
  roomCode: roomCodeSchema,
  clearScratchpad: z.boolean().default(false),
  clearBounties: z.boolean().default(false),
});

export const presignPutBodySchema = z.object({
  roomCode: roomCodeSchema,
  fileId: z.string().min(4).max(64),
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(1).max(128),
  size: z.number().int().positive().max(10 * 1024 * 1024),
  isEncrypted: z.boolean().default(false),
});

export const multipartCreateBodySchema = z.object({
  roomCode: roomCodeSchema,
  fileId: z.string().min(4).max(64),
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(1).max(128),
  size: z.number().int().positive().max(50 * 1024 * 1024 * 1024),
  isEncrypted: z.boolean().default(false),
});

export const multipartSignPartBodySchema = z.object({
  roomCode: roomCodeSchema,
  fileId: z.string().min(4).max(64),
  storageKey: z.string().min(4).max(512),
  uploadId: z.string().min(4).max(512),
  partNumber: z.number().int().min(1).max(10000),
});

export const multipartCompleteBodySchema = z.object({
  roomCode: roomCodeSchema,
  fileId: z.string().min(4).max(64),
  storageKey: z.string().min(4).max(512),
  uploadId: z.string().min(4).max(512),
  parts: z
    .array(
      z.object({
        PartNumber: z.number().int().min(1).max(10000),
        ETag: z.string().min(1).max(256),
      })
    )
    .min(1),
});

export const multipartAbortBodySchema = z.object({
  roomCode: roomCodeSchema,
  fileId: z.string().min(4).max(64),
  storageKey: z.string().min(4).max(512),
  uploadId: z.string().min(4).max(512),
});

export const presignGetBodySchema = z.object({
  roomCode: roomCodeSchema,
  fileId: z.string().min(4).max(64),
  preview: z.boolean().default(false),
});

export const deleteFileBodySchema = z.object({
  roomCode: roomCodeSchema,
  fileId: z.string().min(4).max(64),
});
