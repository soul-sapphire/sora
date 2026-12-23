"use client";

import {
  addDoc,
  collection,
  deleteDoc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { getFirestoreDb } from "@/lib/firebase/client";
import { getClientEnv } from "@/lib/env";
import { supportsFileSystemAccess } from "@/lib/utils/device";
import type { SoraSignal } from "@/lib/types/sora";

const P2P_CHUNK_SIZE = 64 * 1024; // 64 KB
const BUFFERED_AMOUNT_HIGH_WATER = 512 * 1024; // 512 KB
const BUFFERED_AMOUNT_LOW_WATER = 256 * 1024; // 256 KB

export interface IncomingP2POffer {
  transferId: string;
  fromUid: string;
  fromName: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export interface P2PProgress {
  transferId: string;
  fileName: string;
  direction: "up" | "down";
  loaded: number;
  total: number;
  speedBps: number;
  isLan: boolean;
}

interface PeerSession {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  isLan: boolean;
  remoteUid: string;
  pendingIceCandidates: RTCIceCandidateInit[];
}

export function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  const env = getClientEnv();
  if (env.NEXT_PUBLIC_TURN_URL) {
    servers.push({
      urls: env.NEXT_PUBLIC_TURN_URL,
      username: env.NEXT_PUBLIC_TURN_USERNAME,
      credential: env.NEXT_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return servers;
}

export async function inspectConnectionIsLan(
  pc: RTCPeerConnection
): Promise<boolean> {
  try {
    const stats = await pc.getStats();
    let selectedLocalId: string | null = null;
    let selectedRemoteId: string | null = null;

    stats.forEach((report) => {
      if (
        report.type === "candidate-pair" &&
        (report.nominated || report.state === "succeeded")
      ) {
        selectedLocalId = report.localCandidateId;
        selectedRemoteId = report.remoteCandidateId;
      }
    });

    if (!selectedLocalId || !selectedRemoteId) return false;
    const localCand = stats.get(selectedLocalId) as
      | { candidateType?: string; address?: string }
      | undefined;
    const remoteCand = stats.get(selectedRemoteId) as
      | { candidateType?: string; address?: string }
      | undefined;

    if (!localCand || !remoteCand) return false;
    return (
      localCand.candidateType === "host" && remoteCand.candidateType === "host"
    );
  } catch {
    return false;
  }
}

export class P2PManager {
  private peers = new Map<string, PeerSession>();
  private unsubSignals: (() => void) | null = null;
  private cachedIceServers: RTCIceServer[] | null = null;
  private pendingOutgoingFiles = new Map<
    string,
    { file: File; targetUid: string; onProgress: (p: P2PProgress) => void }
  >();
  private incomingOffers = new Map<string, IncomingP2POffer>();

  constructor(
    private roomCode: string,
    private myUid: string,
    private myName: string,
    private getIdToken: () => Promise<string>,
    private callbacks: {
      onOffer: (offer: IncomingP2POffer) => void;
      onProgress: (progress: P2PProgress) => void;
      onComplete: (transferId: string, fileName: string, direction: "up" | "down") => void;
      onError: (transferId: string, message: string) => void;
      onWatchReaction?: (emoji: string, fromUid: string) => void;
    }
  ) {}

  private async resolveIceServers(): Promise<RTCIceServer[]> {
    if (this.cachedIceServers) return this.cachedIceServers;
    try {
      const token = await this.getIdToken();
      if (token) {
        const res = await fetch("/api/turn/credentials", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { iceServers?: RTCIceServer[] };
          if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            this.cachedIceServers = data.iceServers;
            return data.iceServers;
          }
        }
      }
    } catch {
      // Fallback to default STUN
    }
    return buildIceServers();
  }

  start(): void {
    const db = getFirestoreDb();
    const q = query(
      collection(db, "rooms", this.roomCode, "signals"),
      where("toUid", "in", [this.myUid, "*"])
    );

    this.unsubSignals = onSnapshot(q, (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== "added") return;
        const sig = change.doc.data() as SoraSignal;
        if (sig.fromUid === this.myUid) return;

        // Clean up targeted signal promptly
        if (sig.toUid === this.myUid) {
          deleteDoc(change.doc.ref).catch(() => {});
        }
        this.handleSignal(sig).catch((err) => {
          console.error("[P2P signal error]", err);
        });
      });
    });
  }

  stop(): void {
    this.unsubSignals?.();
    this.unsubSignals = null;
    for (const session of this.peers.values()) {
      session.dc?.close();
      session.pc.close();
    }
    this.peers.clear();
  }

  private async sendSignal(
    toUid: string,
    type: SoraSignal["type"],
    payload: unknown
  ) {
    const db = getFirestoreDb();
    await addDoc(collection(db, "rooms", this.roomCode, "signals"), {
      fromUid: this.myUid,
      toUid,
      type,
      payload: JSON.stringify(payload),
      createdAt: Date.now(),
    });
  }

  async sendWatchReaction(emoji: string): Promise<void> {
    await this.sendSignal("*", "watch_reaction", { emoji });
  }

  async offerFile(
    targetUid: string,
    file: File,
    onProgress: (p: P2PProgress) => void
  ): Promise<string> {
    const transferId = `p2p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.pendingOutgoingFiles.set(transferId, { file, targetUid, onProgress });
    await this.sendSignal(targetUid, "p2p_file_offer", {
      transferId,
      fromName: this.myName,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type || "application/octet-stream",
    });
    return transferId;
  }

  async acceptOffer(transferId: string): Promise<void> {
    const offer = this.incomingOffers.get(transferId);
    if (!offer) return;
    await this.sendSignal(offer.fromUid, "p2p_file_accept", { transferId });
  }

  async declineOffer(transferId: string): Promise<void> {
    const offer = this.incomingOffers.get(transferId);
    if (!offer) return;
    this.incomingOffers.delete(transferId);
    await this.sendSignal(offer.fromUid, "p2p_file_decline", { transferId });
  }

  private async getOrCreatePeer(remoteUid: string): Promise<PeerSession> {
    const existing = this.peers.get(remoteUid);
    if (existing && existing.pc.connectionState !== "closed") {
      return existing;
    }

    const iceServers = await this.resolveIceServers();
    const pc = new RTCPeerConnection({ iceServers });
    const session: PeerSession = {
      pc,
      dc: null,
      isLan: false,
      remoteUid,
      pendingIceCandidates: [],
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(remoteUid, "ice", ev.candidate.toJSON()).catch(() => {});
      }
    };

    pc.onconnectionstatechange = async () => {
      if (pc.connectionState === "connected") {
        session.isLan = await inspectConnectionIsLan(pc);
      } else if (pc.connectionState === "failed") {
        for (const [tid, item] of this.pendingOutgoingFiles.entries()) {
          if (item.targetUid === remoteUid) {
            this.pendingOutgoingFiles.delete(tid);
            this.callbacks.onError(
              tid,
              "WebRTC P2P connection failed (4G/firewall NAT). Put both devices on the same Wi-Fi, add a TURN server, or use Cloud Vault."
            );
          }
        }
      }
    };

    pc.ondatachannel = (ev) => {
      this.attachReceiveChannel(session, ev.channel);
    };

    this.peers.set(remoteUid, session);
    return session;
  }

  private attachReceiveChannel(session: PeerSession, dc: RTCDataChannel) {
    dc.binaryType = "arraybuffer";
    session.dc = dc;

    let currentMeta: {
      transferId: string;
      fileName: string;
      fileSize: number;
      mimeType: string;
    } | null = null;
    let receivedBytes = 0;
    let startTime = Date.now();
    let writable: FileSystemWritableFileStream | null = null;
    let memoryChunks: BlobPart[] = [];

    dc.onmessage = async (ev) => {
      if (typeof ev.data === "string") {
        const msg = JSON.parse(ev.data) as {
          kind: "meta" | "eof";
          transferId?: string;
          fileName?: string;
          fileSize?: number;
          mimeType?: string;
        };

        if (msg.kind === "meta" && msg.transferId && msg.fileName) {
          currentMeta = {
            transferId: msg.transferId,
            fileName: msg.fileName,
            fileSize: msg.fileSize ?? 0,
            mimeType: msg.mimeType ?? "application/octet-stream",
          };
          receivedBytes = 0;
          startTime = Date.now();
          memoryChunks = [];
          writable = null;

          if (supportsFileSystemAccess()) {
            try {
              const picker = (
                window as unknown as {
                  showSaveFilePicker: (o: {
                    suggestedName: string;
                  }) => Promise<FileSystemFileHandle>;
                }
              ).showSaveFilePicker;
              const handle = await picker({ suggestedName: currentMeta.fileName });
              writable = await handle.createWritable();
            } catch {
              writable = null;
            }
          }
        } else if (msg.kind === "eof" && currentMeta) {
          if (writable) {
            await writable.close();
          } else {
            const blob = new Blob(memoryChunks, { type: currentMeta.mimeType });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = currentMeta.fileName;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          }
          this.callbacks.onComplete(
            currentMeta.transferId,
            currentMeta.fileName,
            "down"
          );
          currentMeta = null;
          memoryChunks = [];
          writable = null;
        }
        return;
      }

      if (!currentMeta) return;
      const chunk = ev.data as ArrayBuffer;
      receivedBytes += chunk.byteLength;

      if (writable) {
        await writable.write(chunk);
      } else {
        memoryChunks.push(chunk);
      }

      const elapsed = Math.max(0.2, (Date.now() - startTime) / 1000);
      this.callbacks.onProgress({
        transferId: currentMeta.transferId,
        fileName: currentMeta.fileName,
        direction: "down",
        loaded: receivedBytes,
        total: currentMeta.fileSize,
        speedBps: receivedBytes / elapsed,
        isLan: session.isLan,
      });
    };
  }

  private async streamFileOverChannel(
    session: PeerSession,
    dc: RTCDataChannel,
    transferId: string,
    file: File,
    onProgress: (p: P2PProgress) => void
  ) {
    dc.bufferedAmountLowThreshold = BUFFERED_AMOUNT_LOW_WATER;
    dc.send(
      JSON.stringify({
        kind: "meta",
        transferId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || "application/octet-stream",
      })
    );

    const startTime = Date.now();
    let offset = 0;

    while (offset < file.size) {
      if (dc.bufferedAmount > BUFFERED_AMOUNT_HIGH_WATER) {
        await new Promise<void>((resolve) => {
          const onLow = () => {
            dc.removeEventListener("bufferedamountlow", onLow);
            resolve();
          };
          dc.addEventListener("bufferedamountlow", onLow);
        });
      }

      const end = Math.min(offset + P2P_CHUNK_SIZE, file.size);
      const buf = await file.slice(offset, end).arrayBuffer();
      dc.send(buf);
      offset = end;

      const elapsed = Math.max(0.2, (Date.now() - startTime) / 1000);
      const progress: P2PProgress = {
        transferId,
        fileName: file.name,
        direction: "up",
        loaded: offset,
        total: file.size,
        speedBps: offset / elapsed,
        isLan: session.isLan,
      };
      onProgress(progress);
      this.callbacks.onProgress(progress);
    }

    dc.send(JSON.stringify({ kind: "eof", transferId }));
    this.callbacks.onComplete(transferId, file.name, "up");
  }

  private async handleSignal(sig: SoraSignal) {
    const payload = JSON.parse(sig.payload);

    if (sig.type === "watch_reaction") {
      this.callbacks.onWatchReaction?.(payload.emoji, sig.fromUid);
      return;
    }

    if (sig.type === "p2p_file_offer") {
      const offer: IncomingP2POffer = {
        transferId: payload.transferId,
        fromUid: sig.fromUid,
        fromName: payload.fromName,
        fileName: payload.fileName,
        fileSize: payload.fileSize,
        mimeType: payload.mimeType,
      };
      this.incomingOffers.set(offer.transferId, offer);
      this.callbacks.onOffer(offer);
      return;
    }

    if (sig.type === "p2p_file_decline") {
      const item = this.pendingOutgoingFiles.get(payload.transferId);
      if (item) {
        this.pendingOutgoingFiles.delete(payload.transferId);
        this.callbacks.onError(
          payload.transferId,
          "Recipient declined the direct P2P transfer"
        );
      }
      return;
    }

    if (sig.type === "p2p_file_accept") {
      const item = this.pendingOutgoingFiles.get(payload.transferId);
      if (!item) return;

      const session = await this.getOrCreatePeer(sig.fromUid);
      const dc = session.pc.createDataChannel("sora-p2p", { ordered: true });
      dc.binaryType = "arraybuffer";
      session.dc = dc;

      dc.onopen = async () => {
        session.isLan = await inspectConnectionIsLan(session.pc);
        await this.streamFileOverChannel(
          session,
          dc,
          payload.transferId,
          item.file,
          item.onProgress
        );
        this.pendingOutgoingFiles.delete(payload.transferId);
      };

      const offer = await session.pc.createOffer();
      await session.pc.setLocalDescription(offer);
      await this.sendSignal(sig.fromUid, "offer", offer);
      return;
    }

    const session = await this.getOrCreatePeer(sig.fromUid);

    if (sig.type === "offer") {
      await session.pc.setRemoteDescription(new RTCSessionDescription(payload));
      for (const cand of session.pendingIceCandidates) {
        await session.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      session.pendingIceCandidates = [];
      const answer = await session.pc.createAnswer();
      await session.pc.setLocalDescription(answer);
      await this.sendSignal(sig.fromUid, "answer", answer);
    } else if (sig.type === "answer") {
      await session.pc.setRemoteDescription(new RTCSessionDescription(payload));
      for (const cand of session.pendingIceCandidates) {
        await session.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
      session.pendingIceCandidates = [];
    } else if (sig.type === "ice") {
      if (session.pc.remoteDescription) {
        await session.pc.addIceCandidate(new RTCIceCandidate(payload)).catch(() => {});
      } else {
        session.pendingIceCandidates.push(payload);
      }
    }
  }
}
