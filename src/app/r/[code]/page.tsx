"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getFirestoreDb } from "@/lib/firebase/client";
import {
  connectPresence,
  subscribeRoomPresence,
  updateActiveTransferTelemetry,
} from "@/lib/firebase/presence";
import { useIdentity } from "@/components/providers/IdentityProvider";
import { useNotifications } from "@/components/providers/NotificationProvider";
import {
  deriveAuthKey,
  deriveE2EEKey,
  exportE2EEKeyToSession,
  importE2EEKeyFromSession,
} from "@/lib/crypto/password";
import { createE2EEDecryptTransformStream, decryptResponseToBlob } from "@/lib/crypto/e2ee";
import { computeFileFingerprint } from "@/lib/crypto/hash-client";
import { runCloudUpload } from "@/lib/transfer/cloud-engine";
import { P2PManager } from "@/lib/transfer/p2p-engine";
import {
  extractDroppedItems,
  extractFromFolderInput,
  type ExtractedDropFile,
} from "@/lib/transfer/folder-reader";
import { buildAndDownloadZip } from "@/lib/transfer/zip-builder";
import { supportsFileSystemAccess } from "@/lib/utils/device";
import { normalizeRoomCode } from "@/lib/utils/room-code";
import { RoomHeader } from "@/components/room/RoomHeader";
import { LiveRadarBar } from "@/components/room/LiveRadarBar";
import { DropZoneOverlay } from "@/components/room/DropZoneOverlay";
import {
  UploadQueueDrawer,
  type QueuedTransfer,
} from "@/components/room/UploadQueueDrawer";
import { FileVaultGrid } from "@/components/room/FileVaultGrid";
import {
  DuplicateBanner,
  type DuplicateMatch,
} from "@/components/room/DuplicateBanner";
import { BountyPanel } from "@/components/room/BountyPanel";
import { ScratchpadBar } from "@/components/room/ScratchpadBar";
import { ActivityDrawer } from "@/components/room/ActivityDrawer";
import { HostSettingsModal } from "@/components/room/HostSettingsModal";
import { InviteQRModal } from "@/components/room/InviteQRModal";
import { PasswordGateModal } from "@/components/room/PasswordGateModal";
import { CreateBountyModal } from "@/components/room/CreateBountyModal";
import { MediaLightbox } from "@/components/preview/MediaLightbox";
import type {
  RoomRules,
  SoraBounty,
  SoraFile,
  SoraHistoryEvent,
  SoraMember,
  SoraPresence,
  SoraRoom,
  SoraScratchpadNote,
  TransferMode,
  WatchPartyState,
} from "@/lib/types/sora";

function RoomPageInner() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const roomCode = normalizeRoomCode(params.code || "");
  const pairingToken = searchParams.get("pair");

  const { profile, deviceLabel, firebaseConfigured, getIdToken } = useIdentity();
  const { notify } = useNotifications();

  const [room, setRoom] = useState<SoraRoom | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [member, setMember] = useState<SoraMember | null>(null);
  const [membersList, setMembersList] = useState<SoraMember[]>([]);
  const [presenceList, setPresenceList] = useState<SoraPresence[]>([]);
  const [files, setFiles] = useState<SoraFile[]>([]);
  const [bounties, setBounties] = useState<SoraBounty[]>([]);
  const [notes, setNotes] = useState<SoraScratchpadNote[]>([]);
  const [history, setHistory] = useState<SoraHistoryEvent[]>([]);

  const [e2eeKey, setE2eeKey] = useState<CryptoKey | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // UI & Workspace State
  const [transferMode, setTransferMode] = useState<TransferMode>("cloud");
  const [selectedP2PTarget, setSelectedP2PTarget] = useState<string | null>(null);
  const [driftExpiryMinutes, setDriftExpiryMinutes] = useState<number | null>(null);
  const [burnAfterDownloads, setBurnAfterDownloads] = useState<number | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [queue, setQueue] = useState<QueuedTransfer[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [highlightedFileId, setHighlightedFileId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<SoraFile | null>(null);
  const [showQR, setShowQR] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [showBountyModal, setShowBountyModal] = useState(false);
  const [incomingReactions, setIncomingReactions] = useState<
    { id: string; emoji: string }[]
  >([]);

  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const p2pRef = useRef<P2PManager | null>(null);
  const dragCounterRef = useRef(0);

  // Subscribe to Room doc & Member doc
  useEffect(() => {
    if (!firebaseConfigured || !roomCode || !profile) return;
    const db = getFirestoreDb();

    const unsubRoom = onSnapshot(
      doc(db, "rooms", roomCode),
      (snap) => {
        if (!snap.exists()) {
          setRoomError("This Sky does not exist or has expired.");
          setRoom(null);
          return;
        }
        setRoom(snap.data() as SoraRoom);
        setRoomError(null);
      },
      (err) => {
        setRoomError(err.message);
      }
    );

    const unsubMember = onSnapshot(
      doc(db, "rooms", roomCode, "members", profile.uid),
      (snap) => {
        if (snap.exists()) {
          setMember(snap.data() as SoraMember);
        } else {
          setMember(null);
        }
      }
    );

    return () => {
      unsubRoom();
      unsubMember();
    };
  }, [firebaseConfigured, roomCode, profile]);

  const isApproved =
    Boolean(room && member) &&
    member?.status === "approved" &&
    (!room?.isPasswordProtected ||
      member?.keyVersionVerified === room?.keyVersion) &&
    (!room?.isE2EE || Boolean(e2eeKey));

  const isHost = Boolean(isApproved && member?.role === "host");

  // Restore E2EE key from sessionStorage if available
  useEffect(() => {
    if (!room || !room.isE2EE) return;
    importE2EEKeyFromSession(room.code, room.keyVersion).then((k) => {
      if (k) setE2eeKey(k);
    });
  }, [room]);

  // Attempt automatic join for open rooms or pairing links
  const performJoin = useCallback(
    async (password?: string) => {
      if (!room || !profile) return;
      setJoining(true);
      setGateError(null);

      try {
        const token = await getIdToken();

        let authKey: string | null = null;
        if (room.isPasswordProtected && password) {
          if (!room.authSalt) throw new Error("Room authSalt missing");
          authKey = await deriveAuthKey(password, room.authSalt);
        }

        const res = await fetch("/api/rooms/join", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            roomCode: room.code,
            authKey,
            pairingToken: pairingToken || null,
            nickname: profile.nickname,
            avatarType: profile.avatarType,
            avatarValue: profile.avatarValue,
            accentColor: profile.accentColor,
            deviceLabel,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not enter Sky");
        }

        if (room.isE2EE && password && room.encSalt) {
          const derived = await deriveE2EEKey(password, room.encSalt);
          await exportE2EEKeyToSession(room.code, room.keyVersion, derived);
          setE2eeKey(derived);
        }
      } catch (err) {
        setGateError(err instanceof Error ? err.message : "Join failed");
      } finally {
        setJoining(false);
      }
    },
    [room, profile, deviceLabel, getIdToken, pairingToken]
  );

  useEffect(() => {
    if (!room || !profile || isApproved || joining) return;
    if (member?.status === "pending" || member?.status === "kicked") return;
    if (!room.isPasswordProtected && (room.visibility !== "personal" || pairingToken)) {
      performJoin().catch(() => {});
    }
  }, [room, profile, isApproved, member, joining, pairingToken, performJoin]);

  // Subscribe to subcollections + RTDB Presence + WebRTC P2PManager once approved
  useEffect(() => {
    if (!isApproved || !room || !profile) return;
    const db = getFirestoreDb();

    const unsubFiles = onSnapshot(
      query(collection(db, "rooms", room.code, "files"), orderBy("createdAt", "desc")),
      (snap) => {
        const list: SoraFile[] = [];
        snap.forEach((d) => list.push(d.data() as SoraFile));
        setFiles(list);
      }
    );

    const unsubBounties = onSnapshot(
      query(collection(db, "rooms", room.code, "bounties"), orderBy("createdAt", "desc")),
      (snap) => {
        const list: SoraBounty[] = [];
        snap.forEach((d) => list.push(d.data() as SoraBounty));
        setBounties(list);
      }
    );

    const unsubNotes = onSnapshot(
      query(collection(db, "rooms", room.code, "scratchpad"), orderBy("createdAt", "desc")),
      (snap) => {
        const list: SoraScratchpadNote[] = [];
        snap.forEach((d) => list.push(d.data() as SoraScratchpadNote));
        setNotes(list);
      }
    );

    const unsubHistory = onSnapshot(
      query(collection(db, "rooms", room.code, "history"), orderBy("createdAt", "desc")),
      (snap) => {
        const list: SoraHistoryEvent[] = [];
        snap.forEach((d) => list.push(d.data() as SoraHistoryEvent));
        setHistory(list);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, "rooms", room.code, "members"),
      (snap) => {
        const list: SoraMember[] = [];
        snap.forEach((d) => list.push(d.data() as SoraMember));
        setMembersList(list);
      }
    );

    const unsubPresence = subscribeRoomPresence(room.code, setPresenceList);
    const disconnectPresence = connectPresence(room.code, {
      uid: profile.uid,
      nickname: profile.nickname,
      avatarType: profile.avatarType,
      avatarValue: profile.avatarValue,
      accentColor: profile.accentColor,
      deviceLabel,
    });

    const p2p = new P2PManager(room.code, profile.uid, profile.nickname, getIdToken, {
      onOffer: (offer) => {
        notify({
          title: `Direct P2P from ${offer.fromName}`,
          message: `${offer.fileName}`,
          variant: "info",
          chime: "p2p",
          roomCode: room.code,
          actionLabel: "Accept",
          onAction: () => p2p.acceptOffer(offer.transferId),
          secondaryLabel: "Decline",
          onSecondary: () => p2p.declineOffer(offer.transferId),
        });
      },
      onProgress: (p) => {
        updateActiveTransferTelemetry(room.code, profile.uid, {
          fileName: p.fileName,
          direction: p.direction,
          progress: p.total > 0 ? (p.loaded / p.total) * 100 : 0,
          speedBps: p.speedBps,
          targetUid: null,
          mode: "p2p",
        });
      },
      onComplete: (_id, fileName, direction) => {
        updateActiveTransferTelemetry(room.code, profile.uid, null);
        notify({
          title:
            direction === "up"
              ? `P2P sent: ${fileName}`
              : `P2P received: ${fileName}`,
          variant: "success",
          chime: "upload",
          roomCode: room.code,
        });
      },
      onError: (id, msg) => {
        updateActiveTransferTelemetry(room.code, profile.uid, null);
        setQueue((prev) =>
          prev.map((q) =>
            q.id === id ? { ...q, status: "failed", error: msg } : q
          )
        );
        notify({ title: "P2P Transfer", message: msg, variant: "warning" });
      },
      onWatchReaction: (emoji) => {
        const rid = `${Date.now()}-${Math.random()}`;
        setIncomingReactions((prev) => [...prev.slice(-6), { id: rid, emoji }]);
        setTimeout(() => {
          setIncomingReactions((prev) => prev.filter((r) => r.id !== rid));
        }, 2400);
      },
    });
    p2p.start();
    p2pRef.current = p2p;

    return () => {
      unsubFiles();
      unsubBounties();
      unsubNotes();
      unsubHistory();
      unsubMembers();
      unsubPresence();
      disconnectPresence();
      p2p.stop();
      p2pRef.current = null;
    };
  }, [isApproved, room, profile, deviceLabel, notify]);

  // Enqueue & execute upload
  const executeUpload = useCallback(
    async (
      item: ExtractedDropFile,
      contentHash: string,
      bountyId: string | null = null
    ) => {
      if (!room || !profile) return;
      const transferId = `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (transferMode === "p2p") {
        if (!selectedP2PTarget) {
          notify({
            title: "Select a peer on Live Radar",
            message: "Click an online device chip before beaming via Direct P2P.",
            variant: "warning",
          });
          return;
        }
        setQueue((prev) => [
          ...prev,
          {
            id: transferId,
            file: item.file,
            mode: "p2p",
            status: "uploading",
            loadedBytes: 0,
            totalBytes: item.file.size,
            speedBps: 0,
            relativePath: item.relativePath,
            folderBatchId: item.folderBatchId,
            folderRootName: item.folderRootName,
            bountyId,
          },
        ]);

        await p2pRef.current?.offerFile(selectedP2PTarget, item.file, (p) => {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === transferId
                ? {
                    ...q,
                    loadedBytes: p.loaded,
                    totalBytes: p.total,
                    speedBps: p.speedBps,
                    status: p.loaded >= p.total ? "completed" : "uploading",
                  }
                : q
            )
          );
        });
        return;
      }

      // Cloud Vault upload
      const controller = new AbortController();
      abortControllersRef.current.set(transferId, controller);

      setQueue((prev) => [
        ...prev,
        {
          id: transferId,
          file: item.file,
          mode: "cloud",
          status: "uploading",
          loadedBytes: 0,
          totalBytes: item.file.size,
          speedBps: 0,
          relativePath: item.relativePath,
          folderBatchId: item.folderBatchId,
          folderRootName: item.folderRootName,
          bountyId,
        },
      ]);

      try {
        const token = await getIdToken();
        const expiresAt = driftExpiryMinutes
          ? Date.now() + driftExpiryMinutes * 60_000
          : null;

        await runCloudUpload({
          roomCode: room.code,
          fileId: transferId,
          file: item.file,
          relativePath: item.relativePath,
          folderBatchId: item.folderBatchId,
          folderRootName: item.folderRootName,
          contentHash,
          idToken: token,
          sender: {
            uid: profile.uid,
            name: profile.nickname,
            avatar: profile.avatarValue,
            accent: profile.accentColor,
            device: deviceLabel,
          },
          e2eeKey: room.isE2EE ? e2eeKey : null,
          keyVersion: room.isE2EE ? room.keyVersion : null,
          expiresAt,
          maxDownloads: burnAfterDownloads,
          bountyId,
          signal: controller.signal,
          onProgress: (loaded, total, speedBps) => {
            setQueue((prev) =>
              prev.map((q) =>
                q.id === transferId
                  ? { ...q, loadedBytes: loaded, totalBytes: total, speedBps }
                  : q
              )
            );
            updateActiveTransferTelemetry(room.code, profile.uid, {
              fileName: item.file.name,
              direction: "up",
              progress: total > 0 ? (loaded / total) * 100 : 0,
              speedBps,
              targetUid: null,
              mode: "cloud",
            });
          },
        });

        setQueue((prev) =>
          prev.map((q) =>
            q.id === transferId
              ? { ...q, status: "completed", loadedBytes: q.totalBytes }
              : q
          )
        );
        updateActiveTransferTelemetry(room.code, profile.uid, null);
        notify({
          title: `Dropped ${item.file.name}`,
          variant: "success",
          chime: "upload",
          roomCode: room.code,
        });

        if (bountyId) {
          const db = getFirestoreDb();
          await updateDoc(doc(db, "rooms", room.code, "bounties", bountyId), {
            status: "fulfilled",
            fulfilledFileId: transferId,
            fulfilledByName: profile.nickname,
            fulfilledAt: Date.now(),
          });
        }
      } catch (err) {
        updateActiveTransferTelemetry(room.code, profile.uid, null);
        if (err instanceof DOMException && err.name === "AbortError") {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === transferId && q.status !== "cancelled"
                ? { ...q, status: "paused" }
                : q
            )
          );
          return;
        }
        setQueue((prev) =>
          prev.map((q) =>
            q.id === transferId
              ? {
                  ...q,
                  status: "failed",
                  error: err instanceof Error ? err.message : "Upload failed",
                }
              : q
          )
        );
      } finally {
        abortControllersRef.current.delete(transferId);
      }
    },
    [
      room,
      profile,
      transferMode,
      selectedP2PTarget,
      getIdToken,
      driftExpiryMinutes,
      burnAfterDownloads,
      deviceLabel,
      e2eeKey,
      notify,
    ]
  );

  // Smart duplicate check before uploading
  const processIncomingDrops = useCallback(
    async (items: ExtractedDropFile[], bountyId: string | null = null) => {
      if (!room || !profile) return;
      for (const item of items) {
        const hash = await computeFileFingerprint(item.file);
        const existing = files.find(
          (f) => f.uploadStatus === "ready" && f.contentHash === hash
        );
        if (existing && transferMode === "cloud" && !item.folderBatchId) {
          const dupId = `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          setDuplicates((prev) => [
            ...prev,
            {
              id: dupId,
              newFile: item.file,
              existingFile: existing,
              onJump: () => {
                setHighlightedFileId(existing.id);
                document
                  .getElementById(`file-${existing.id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
                setTimeout(() => setHighlightedFileId(null), 2500);
                setDuplicates((p) => p.filter((d) => d.id !== dupId));
              },
              onRepin: async () => {
                const db = getFirestoreDb();
                await updateDoc(doc(db, "rooms", room.code, "files", existing.id), {
                  pinned: true,
                });
                setDuplicates((p) => p.filter((d) => d.id !== dupId));
              },
              onUploadAnyway: () => {
                setDuplicates((p) => p.filter((d) => d.id !== dupId));
                executeUpload(item, hash, bountyId);
              },
              onDismiss: () => {
                setDuplicates((p) => p.filter((d) => d.id !== dupId));
              },
            },
          ]);
        } else {
          executeUpload(item, hash, bountyId);
        }
      }
    },
    [room, profile, files, transferMode, executeUpload]
  );

  // Global window Drag & Drop + Ctrl+V Paste Teleport
  useEffect(() => {
    if (!isApproved || !room || !profile) return;

    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current++;
      setIsDraggingOver(true);
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = () => {
      dragCounterRef.current--;
      if (dragCounterRef.current <= 0) {
        dragCounterRef.current = 0;
        setIsDraggingOver(false);
      }
    };
    const onDrop = async (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDraggingOver(false);
      if (!e.dataTransfer) return;
      const extracted = await extractDroppedItems(e.dataTransfer);
      if (extracted.length > 0) {
        processIncomingDrops(extracted);
      }
    };

    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const clipFiles = e.clipboardData?.files;
      if (clipFiles && clipFiles.length > 0) {
        const mapped: ExtractedDropFile[] = Array.from(clipFiles).map((f) => {
          const name =
            f.name && f.name !== "image.png"
              ? f.name
              : `screenshot-${Date.now()}.png`;
          return {
            file: new File([f], name, { type: f.type }),
            relativePath: null,
            folderBatchId: null,
            folderRootName: null,
          };
        });
        processIncomingDrops(mapped);
        return;
      }

      const text = e.clipboardData?.getData("text/plain")?.trim();
      if (text) {
        const db = getFirestoreDb();
        const noteId = `note-${Date.now()}`;
        const isUrl = /^https?:\/\/\S+$/i.test(text);
        await setDoc(doc(db, "rooms", room.code, "scratchpad", noteId), {
          id: noteId,
          kind: isUrl ? "link" : "text",
          language: null,
          content: text,
          authorUid: profile.uid,
          authorName: profile.nickname,
          authorAccent: profile.accentColor,
          authorDevice: deviceLabel,
          pinned: false,
          createdAt: Date.now(),
        });
        notify({ title: "Teleported clipboard to Scratchpad", variant: "info" });
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("paste", onPaste);

    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("paste", onPaste);
    };
  }, [isApproved, room, profile, deviceLabel, processIncomingDrops, notify]);

  // Download file (handles E2EE streaming decrypt)
  const handleDownloadFile = async (file: SoraFile) => {
    if (!room) return;
    try {
      if (file.isEncrypted && !e2eeKey) {
        notify({
          title: "Missing E2EE Key",
          message: "Re-enter the Sky password to decrypt files.",
          variant: "warning",
        });
        return;
      }
      const token = await getIdToken();
      const res = await fetch("/api/r2/presign-get", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          roomCode: room.code,
          fileId: file.id,
          preview: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Download failed");

      if (data.burnedAfterThis) {
        notify({
          title: "封印 Fūin Triggered",
          message: `${file.name} reached its download limit and has been wiped.`,
          variant: "burn",
          chime: "burn",
          roomCode: room.code,
        });
      }

      if (!file.isEncrypted) {
        const a = document.createElement("a");
        a.href = data.url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }

      // E2EE client-side decryption
      const encRes = await fetch(data.url);
      if (!encRes.ok || !encRes.body) {
        throw new Error("Failed to fetch encrypted file");
      }

      if (file.size > 250 * 1024 * 1024 && supportsFileSystemAccess()) {
        try {
          const picker = (
            window as unknown as {
              showSaveFilePicker: (o: {
                suggestedName: string;
              }) => Promise<FileSystemFileHandle>;
            }
          ).showSaveFilePicker;
          const handle = await picker({ suggestedName: file.name });
          const writable = await handle.createWritable();
          await encRes.body
            .pipeThrough(createE2EEDecryptTransformStream(e2eeKey!))
            .pipeTo(writable);
          return;
        } catch {
          // Fall back to Blob download if user gesture expired or picker cancelled
        }
      }

      const blob = await decryptResponseToBlob(
        encRes,
        e2eeKey!,
        file.originalMimeType
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      notify({
        title: "Download error",
        message: err instanceof Error ? err.message : "Unknown error",
        variant: "warning",
      });
    }
  };

  if (roomError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="sora-glass max-w-md rounded-3xl p-8 text-center space-y-3">
          <h1 className="text-xl font-extrabold">Sky Unavailable</h1>
          <p className="text-xs text-[var(--sora-text-muted)]">{roomError}</p>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex min-h-screen items-center justify-center text-xs text-[var(--sora-text-muted)]">
        Connecting to Sky {roomCode}...
      </div>
    );
  }

  if (!isApproved) {
    return (
      <PasswordGateModal
        roomCode={room.code}
        roomName={room.name}
        isPasswordProtected={room.isPasswordProtected}
        isE2EE={room.isE2EE}
        requiresApproval={member?.status === "pending"}
        errorMsg={
          member?.status === "kicked"
            ? "You have been removed from this Sky."
            : gateError
        }
        submitting={joining}
        onUnlock={performJoin}
      />
    );
  }

  const canUpload =
    (!room.rules.viewOnly && room.rules.allowUpload) || isHost;

  return (
    <div className="relative min-h-screen pb-24">
      <RoomHeader
        room={room}
        onlineCount={presenceList.length}
        isHost={isHost}
        onOpenQR={() => setShowQR(true)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenActivity={() => setShowActivity(true)}
      />

      <LiveRadarBar
        members={presenceList}
        myUid={profile?.uid || ""}
        selectedP2PTarget={selectedP2PTarget}
        onSelectP2PTarget={(uid) =>
          setSelectedP2PTarget((cur) => (cur === uid ? null : uid))
        }
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-5 sm:px-6">
        <DuplicateBanner matches={duplicates} />

        <BountyPanel
          bounties={bounties}
          onFulfill={(bountyId, fileList) => {
            const mapped: ExtractedDropFile[] = Array.from(fileList).map((f) => ({
              file: f,
              relativePath: null,
              folderBatchId: null,
              folderRootName: null,
            }));
            processIncomingDrops(mapped, bountyId);
          }}
          onJumpToFile={(fid) => {
            setHighlightedFileId(fid);
            document
              .getElementById(`file-${fid}`)
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
            setTimeout(() => setHighlightedFileId(null), 2500);
          }}
        />

        <FileVaultGrid
          files={files}
          myUid={profile?.uid || ""}
          isHost={isHost}
          canUpload={canUpload}
          transferMode={transferMode}
          onTransferModeChange={setTransferMode}
          hasP2PTarget={Boolean(selectedP2PTarget)}
          driftExpiryMinutes={driftExpiryMinutes}
          onDriftExpiryChange={setDriftExpiryMinutes}
          burnAfterDownloads={burnAfterDownloads}
          onBurnAfterChange={setBurnAfterDownloads}
          onPickFiles={(fl) => {
            const mapped: ExtractedDropFile[] = Array.from(fl).map((f) => ({
              file: f,
              relativePath: null,
              folderBatchId: null,
              folderRootName: null,
            }));
            processIncomingDrops(mapped);
          }}
          onPickFolder={(fl) => {
            processIncomingDrops(extractFromFolderInput(fl));
          }}
          onRequestBounty={() => setShowBountyModal(true)}
          onPreview={(f) => setPreviewFile(f)}
          onDownload={handleDownloadFile}
          onDownloadAllZip={async () => {
            const ready = files.filter((f) => f.uploadStatus === "ready");
            const total = ready.reduce((a, f) => a + f.size, 0);
            if (
              total > 1024 * 1024 * 1024 &&
              !confirm("Total size exceeds 1 GB. Bundle into ZIP anyway?")
            ) {
              return;
            }
            const token = await getIdToken();
            await buildAndDownloadZip({
              roomCode: room.code,
              files: ready,
              zipFileName: `sora-${room.code}`,
              idToken: token,
              e2eeKey,
            });
          }}
          onDownloadFolderZip={async (folderFiles, folderName) => {
            const token = await getIdToken();
            await buildAndDownloadZip({
              roomCode: room.code,
              files: folderFiles,
              zipFileName: folderName,
              idToken: token,
              e2eeKey,
            });
          }}
          onTogglePin={async (f) => {
            const db = getFirestoreDb();
            await updateDoc(doc(db, "rooms", room.code, "files", f.id), {
              pinned: !f.pinned,
            });
          }}
          onDelete={async (f) => {
            try {
              const token = await getIdToken();
              const res = await fetch("/api/r2/delete", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ roomCode: room.code, fileId: f.id }),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                throw new Error(data.error || "Delete failed");
              }
              notify({ title: `Removed ${f.name}`, variant: "info" });
            } catch (err) {
              notify({
                title: "Could not delete file",
                message: err instanceof Error ? err.message : "Unknown error",
                variant: "warning",
              });
            }
          }}
          onToggleReaction={async (f, emoji) => {
            if (!profile) return;
            const db = getFirestoreDb();
            const current = f.reactions?.[emoji] ?? [];
            const next = current.includes(profile.uid)
              ? current.filter((u) => u !== profile.uid)
              : [...current, profile.uid];
            await updateDoc(doc(db, "rooms", room.code, "files", f.id), {
              [`reactions.${emoji}`]: next,
            });
          }}
          highlightedFileId={highlightedFileId}
        />

        <ScratchpadBar
          notes={notes}
          myUid={profile?.uid || ""}
          isHost={isHost}
          canPost={!room.rules.viewOnly || isHost}
          onPostNote={async (kind, content, language) => {
            if (!profile) return;
            const db = getFirestoreDb();
            const noteId = `note-${Date.now()}`;
            await setDoc(doc(db, "rooms", room.code, "scratchpad", noteId), {
              id: noteId,
              kind,
              language,
              content,
              authorUid: profile.uid,
              authorName: profile.nickname,
              authorAccent: profile.accentColor,
              authorDevice: deviceLabel,
              pinned: false,
              createdAt: Date.now(),
            });
          }}
          onTogglePin={async (n) => {
            const db = getFirestoreDb();
            await updateDoc(doc(db, "rooms", room.code, "scratchpad", n.id), {
              pinned: !n.pinned,
            });
          }}
          onDeleteNote={async (noteId) => {
            const db = getFirestoreDb();
            await deleteDoc(doc(db, "rooms", room.code, "scratchpad", noteId));
          }}
        />
      </main>

      <DropZoneOverlay visible={isDraggingOver} roomName={room.name} />

      <UploadQueueDrawer
        items={queue}
        onPause={(id) => {
          abortControllersRef.current.get(id)?.abort();
        }}
        onResume={(id) => {
          const item = queue.find((q) => q.id === id);
          if (!item) return;
          setQueue((prev) => prev.filter((q) => q.id !== id));
          computeFileFingerprint(item.file).then((hash) =>
            executeUpload(
              {
                file: item.file,
                relativePath: item.relativePath,
                folderBatchId: item.folderBatchId,
                folderRootName: item.folderRootName,
              },
              hash,
              item.bountyId
            )
          );
        }}
        onRetry={(id) => {
          const item = queue.find((q) => q.id === id);
          if (!item) return;
          setQueue((prev) => prev.filter((q) => q.id !== id));
          computeFileFingerprint(item.file).then((hash) =>
            executeUpload(
              {
                file: item.file,
                relativePath: item.relativePath,
                folderBatchId: item.folderBatchId,
                folderRootName: item.folderRootName,
              },
              hash,
              item.bountyId
            )
          );
        }}
        onCancel={(id) => {
          abortControllersRef.current.get(id)?.abort();
          setQueue((prev) => prev.filter((q) => q.id !== id));
        }}
        onClearCompleted={() => {
          setQueue((prev) => prev.filter((q) => q.status !== "completed"));
        }}
      />

      <ActivityDrawer
        open={showActivity}
        onClose={() => setShowActivity(false)}
        roomCode={room.code}
        events={history}
      />

      <InviteQRModal
        open={showQR}
        onClose={() => setShowQR(false)}
        roomCode={room.code}
        roomName={room.name}
        isPasswordProtected={room.isPasswordProtected}
      />

      <HostSettingsModal
        open={showSettings}
        onClose={() => setShowSettings(false)}
        room={room}
        members={membersList}
        onUpdateRules={async (rules: RoomRules) => {
          const db = getFirestoreDb();
          await updateDoc(doc(db, "rooms", room.code), { rules });
        }}
        onApproveMember={async (uid, approve) => {
          const db = getFirestoreDb();
          await updateDoc(doc(db, "rooms", room.code, "members", uid), {
            status: approve ? "approved" : "kicked",
          });
        }}
        onKickMember={async (uid) => {
          const db = getFirestoreDb();
          await updateDoc(doc(db, "rooms", room.code, "members", uid), {
            status: "kicked",
          });
        }}
      />

      <CreateBountyModal
        open={showBountyModal}
        onClose={() => setShowBountyModal(false)}
        onCreate={async (title, bountyNotes) => {
          if (!profile) return;
          const db = getFirestoreDb();
          const bountyId = `b-${Date.now()}`;
          await setDoc(doc(db, "rooms", room.code, "bounties", bountyId), {
            id: bountyId,
            title,
            notes: bountyNotes,
            requestedByUid: profile.uid,
            requestedByName: profile.nickname,
            createdAt: Date.now(),
            status: "open",
            fulfilledFileId: null,
            fulfilledByName: null,
            fulfilledAt: null,
          });
        }}
      />

      <MediaLightbox
        file={previewFile}
        files={files}
        roomCode={room.code}
        myUid={profile?.uid || ""}
        getIdToken={getIdToken}
        e2eeKey={e2eeKey}
        watchParty={room.watchParty}
        onSyncWatchParty={async (patch: Partial<WatchPartyState>) => {
          const db = getFirestoreDb();
          await updateDoc(doc(db, "rooms", room.code), {
            watchParty: { ...room.watchParty, ...patch },
          });
        }}
        onSendWatchReaction={(emoji) => p2pRef.current?.sendWatchReaction(emoji)}
        incomingReactions={incomingReactions}
        onClose={() => setPreviewFile(null)}
        onSelectFile={(f) => setPreviewFile(f)}
        onDownload={handleDownloadFile}
      />
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-xs text-[var(--sora-text-muted)]">
          Connecting to Sky...
        </div>
      }
    >
      <RoomPageInner />
    </Suspense>
  );
}
